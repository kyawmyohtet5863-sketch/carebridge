<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Models\AssessmentResult;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportComment;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Marks and subject comments:
 * - Administrators with `assessments.edit` for the section (a Main Admin: any).
 * - Teachers only for a section and subject they have an active assignment for.
 * - The exam period must belong to the section's academic year.
 * - Marks are between 0 and the exam period's maximum.
 * - Once a student's report is submitted or published, their marks and
 *   comments for that exam period are locked.
 */
class ResultsService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AttendanceService $attendance,
        private readonly AccessService $access,
    ) {}

    public function canEnter(User $user, Section $section, Subject $subject): bool
    {
        return match ($user->role) {
            UserRole::MainAdmin, UserRole::SubAdmin => $this->access->can($user, Capability::AssessmentsEdit, $section->id),
            UserRole::Teacher => (bool) $user->teacher?->isAssignedTo($section->id, $subject->id),
            default => false,
        };
    }

    /** Throws a validation error (field `exam_period_id`) for a period from another academic year. */
    public function assertPeriodMatches(Section $section, ExamPeriod $period): void
    {
        if ($period->academic_year_id !== $section->academic_year_id) {
            throw ValidationException::withMessages([
                'exam_period_id' => ['This exam period belongs to a different academic year than the section.'],
            ]);
        }
    }

    /**
     * Active students enrolled in the section, ordered by name.
     *
     * @return Collection<int, Student>
     */
    public function students(Section $section): Collection
    {
        return $this->attendance->students($section);
    }

    /**
     * Each student's report for the exam period, keyed by student id.
     *
     * @param  Collection<int, Student>  $students
     * @return Collection<int, MonthlyReport>
     */
    public function reportsFor(Collection $students, ExamPeriod $period, bool $lock = false): Collection
    {
        return MonthlyReport::query()
            ->whereIn('student_id', $students->pluck('id'))
            ->where('exam_period_id', $period->id)
            ->when($lock, fn ($q) => $q->lockForUpdate())
            ->get()
            ->keyBy('student_id');
    }

    /**
     * @param  Collection<int, Student>  $students
     * @return Collection<int, AssessmentResult> keyed by student id
     */
    public function resultsFor(Collection $students, ExamPeriod $period, Subject $subject): Collection
    {
        return AssessmentResult::query()
            ->with('enteredBy')
            ->whereIn('student_id', $students->pluck('id'))
            ->where('exam_period_id', $period->id)
            ->where('subject_id', $subject->id)
            ->get()
            ->keyBy('student_id');
    }

    /**
     * @param  Collection<int, MonthlyReport>  $reports
     * @return Collection<int, ReportComment> keyed by student id
     */
    public function commentsFor(Collection $reports, Subject $subject): Collection
    {
        $studentByReport = $reports->mapWithKeys(fn (MonthlyReport $r) => [$r->id => $r->student_id]);

        return ReportComment::query()
            ->whereIn('monthly_report_id', $reports->pluck('id'))
            ->where('subject_id', $subject->id)
            ->get()
            ->keyBy(fn (ReportComment $c) => $studentByReport[$c->monthly_report_id]);
    }

    /**
     * Save marks and subject comments for many students at once. Either every
     * entry is saved or none is. A null mark or empty comment removes it.
     *
     * @param  list<array{student_id: string, mark: float|int|string|null, comment?: string|null}>  $entries
     */
    public function saveMany(User $user, Section $section, Subject $subject, ExamPeriod $period, array $entries): void
    {
        $enrolled = $this->students($section)->keyBy('public_id');
        $max = (float) $period->max_mark;

        $errors = [];
        foreach ($entries as $index => $entry) {
            if (! $enrolled->has($entry['student_id'])) {
                $errors["records.{$index}.student_id"] = ['This student is not enrolled in the section.'];
            }
            if ($entry['mark'] !== null && (float) $entry['mark'] > $max) {
                $errors["records.{$index}.mark"] = ["The mark must not exceed the configured maximum ({$this->format($max)})."];
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        DB::transaction(function () use ($user, $section, $subject, $period, $entries, $enrolled) {
            // Lock the reports so a submission cannot slip in between the check and the save.
            $reports = $this->reportsFor($enrolled->values(), $period, lock: true);

            $locked = [];
            foreach ($entries as $index => $entry) {
                $report = $reports->get($enrolled[$entry['student_id']]->id);
                if ($report && ! $report->status->isEditableByTeacher()) {
                    $locked["records.{$index}.student_id"] = ["{$enrolled[$entry['student_id']]->name}'s report is {$report->status->value} and can no longer be changed."];
                }
            }
            if ($locked) {
                throw ValidationException::withMessages($locked);
            }

            $results = $this->resultsFor($enrolled->values(), $period, $subject);

            foreach ($entries as $entry) {
                $student = $enrolled[$entry['student_id']];
                $report = $reports->get($student->id) ?? $this->createReport($student, $section, $period);

                $this->saveMark($user, $student, $subject, $period, $results->get($student->id), $entry['mark']);
                if (array_key_exists('comment', $entry)) {
                    $this->saveComment($user, $report, $subject->id, $entry['comment']);
                }
            }
        });
    }

    private function createReport(Student $student, Section $section, ExamPeriod $period): MonthlyReport
    {
        $report = MonthlyReport::create([
            'student_id' => $student->id,
            'section_id' => $section->id,
            'exam_period_id' => $period->id,
        ]);
        $this->audit->created('monthly_report', $report);

        return $report;
    }

    private function saveMark(User $user, Student $student, Subject $subject, ExamPeriod $period, ?AssessmentResult $result, mixed $mark): void
    {
        if ($mark === null) {
            if ($result) {
                $result->delete();
                $this->audit->deleted('assessment_result', $result);
            }

            return;
        }

        if ($result) {
            $result->mark = $mark;
            if ($result->isDirty()) {
                $result->entered_by = $user->id;
                $result->save();
                $this->audit->updated('assessment_result', $result);
            }

            return;
        }

        $result = AssessmentResult::create([
            'student_id' => $student->id,
            'exam_period_id' => $period->id,
            'subject_id' => $subject->id,
            'mark' => $mark,
            'max_mark' => $period->max_mark,
            'entered_by' => $user->id,
        ]);
        $this->audit->created('assessment_result', $result);
    }

    /** Subject comment (subject id) or general comment (null). Blank text removes it. */
    public function saveComment(User $user, MonthlyReport $report, ?int $subjectId, ?string $body): void
    {
        $body = trim((string) $body);
        $comment = ReportComment::query()
            ->where('monthly_report_id', $report->id)
            ->where('subject_id', $subjectId)
            ->first();

        if ($body === '') {
            if ($comment) {
                $comment->delete();
                $this->audit->deleted('report_comment', $comment);
            }

            return;
        }

        if ($comment) {
            $comment->body = $body;
            if ($comment->isDirty()) {
                $comment->author_id = $user->id;
                $comment->save();
                $this->audit->updated('report_comment', $comment);
            }

            return;
        }

        $comment = ReportComment::create([
            'monthly_report_id' => $report->id,
            'subject_id' => $subjectId,
            'author_id' => $user->id,
            'body' => $body,
        ]);
        $this->audit->created('report_comment', $comment);
    }

    /** 100.0 => "100", 92.5 => "92.5" */
    private function format(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, '.', ''), '0'), '.');
    }
}
