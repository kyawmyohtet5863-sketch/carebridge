<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Exceptions\RecordChangedException;
use App\Models\AssessmentResult;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportComment;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Marks and subject comments:
 * - Administrators with `assessments.edit` for the section (a Main Admin: any).
 * - Teachers only for a section and subject they have an active assignment for.
 * - The exam period must belong to the section's academic year.
 * - Marks are between 0 and the exam period's maximum. A student may instead
 *   be recorded as not assessed (no mark): zero is a score, not missing data.
 * - Once a student's report is submitted or published, their marks and
 *   comments for that exam period are locked.
 * - Saves are checked against the version each row was loaded with, and
 *   corrections of earlier-day values need a reason (RecordChanges).
 */
class ResultsService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AttendanceService $attendance,
        private readonly AccessService $access,
        private readonly RecordChanges $changes,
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
     * One student's mark and subject comment, as compared and versioned.
     *
     * @return array{mark: float|null, not_assessed: bool, comment: string|null}|null
     */
    public function values(?AssessmentResult $result, ?ReportComment $comment): ?array
    {
        if (! $result && ! $comment) {
            return null;
        }

        return [
            'mark' => $result?->markValue(),
            'not_assessed' => (bool) $result?->not_assessed,
            'comment' => $comment?->body,
        ];
    }

    public function version(?AssessmentResult $result, ?ReportComment $comment): ?string
    {
        return $this->changes->version($this->values($result, $comment));
    }

    /** Whether changing this row now is a correction that needs a reason. */
    public function needsReason(?AssessmentResult $result, ?ReportComment $comment): bool
    {
        return $this->changes->isFromEarlierDay($result?->updated_at)
            || $this->changes->isFromEarlierDay($comment?->updated_at);
    }

    /**
     * Save marks and subject comments for many students at once. Either every
     * entry is saved or none is. A null mark or empty comment removes it;
     * `not_assessed` records the student as not assessed (and needs a null mark).
     *
     * Each entry carries the `version` it was loaded with (null for a student
     * with nothing saved). If anyone saved in between, nothing is saved and
     * the changed students are returned for review (409).
     *
     * @param  list<array{student_id: string, mark: float|int|string|null, not_assessed?: bool, comment?: string|null, version: string|null}>  $entries
     */
    public function saveMany(User $user, Section $section, Subject $subject, ExamPeriod $period, array $entries, ?string $reason = null): void
    {
        $enrolled = $this->students($section)->keyBy('public_id');
        $max = (float) $period->max_mark;

        $notAssessedWithMark = [];
        foreach ($entries as $index => $entry) {
            if (($entry['not_assessed'] ?? false) && $entry['mark'] !== null) {
                $notAssessedWithMark["records.{$index}.mark"] = ['not_assessed_with_mark', 'A student who was not assessed cannot also have a mark.'];
            }
        }
        if ($notAssessedWithMark) {
            throw CodedValidationException::withCodes($notAssessedWithMark);
        }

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

        try {
            DB::transaction(function () use ($user, $section, $subject, $period, $entries, $enrolled, $reason) {
                // Lock the reports so a submission cannot slip in between the check and the save.
                $reports = $this->reportsFor($enrolled->values(), $period, lock: true);

                $locked = [];
                $yearClosed = [];
                $closedYear = $section->academicYear->isClosed();
                foreach ($entries as $index => $entry) {
                    $report = $reports->get($enrolled[$entry['student_id']]->id);
                    if ($report && ! $report->status->isEditableByTeacher()) {
                        $locked["records.{$index}.student_id"] = ["{$enrolled[$entry['student_id']]->name}'s report is {$report->status->value} and can no longer be changed."];
                    } elseif (! $this->isOpen($section, $report, $closedYear)) {
                        $yearClosed["records.{$index}.student_id"] = ['year_closed',
                            "{$section->academicYear->name} is closed. Marks change only for a report the Main Admin reopens."];
                    }
                }
                if ($locked) {
                    throw ValidationException::withMessages($locked);
                }
                if ($yearClosed) {
                    throw CodedValidationException::withCodes($yearClosed);
                }

                $results = AssessmentResult::query()
                    ->with('enteredBy')
                    ->whereIn('student_id', $enrolled->pluck('id'))
                    ->where('exam_period_id', $period->id)
                    ->where('subject_id', $subject->id)
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('student_id');
                $comments = $this->commentsFor($reports, $subject);

                $conflicts = [];
                $correctsEarlierDay = false;
                $planned = [];
                foreach ($entries as $entry) {
                    $student = $enrolled[$entry['student_id']];
                    $result = $results->get($student->id);
                    $comment = $comments->get($student->id);
                    $old = $this->values($result, $comment);

                    if ($this->version($result, $comment) !== ($entry['version'] ?? null)) {
                        [$changedAt, $changedBy] = $this->lastChange($result, $comment);
                        $conflicts[] = [
                            'student_id' => $student->public_id,
                            'name' => $student->name,
                            'current' => $old,
                            'version' => $this->version($result, $comment),
                            'changed_by' => $changedBy,
                            'changed_at' => $changedAt?->toIso8601String(),
                        ];
                    }

                    $new = [
                        'mark' => $entry['mark'] === null ? null : (float) $entry['mark'],
                        'not_assessed' => (bool) ($entry['not_assessed'] ?? false),
                        'comment' => array_key_exists('comment', $entry)
                            ? (trim((string) $entry['comment']) ?: null)
                            : $comment?->body,
                    ];
                    if ($new === ['mark' => null, 'not_assessed' => false, 'comment' => null]) {
                        $new = null;
                    }
                    if ($old !== $new) {
                        $planned[] = [$entry, $student, $result, $old, $new];
                        if ($old !== null && $this->needsReason($result, $comment)) {
                            $correctsEarlierDay = true;
                        }
                    }
                }
                if ($conflicts) {
                    throw new RecordChangedException($conflicts);
                }
                $this->changes->assertReason($correctsEarlierDay, $reason);

                foreach ($planned as [$entry, $student, $result, $old, $new]) {
                    $report = $reports->get($student->id) ?? $this->createReport($student, $section, $period);

                    $this->saveMark($user, $student, $subject, $period, $result, $new['mark'] ?? null, $new['not_assessed'] ?? false);
                    if (array_key_exists('comment', $entry)) {
                        $this->saveComment($user, $report, $subject->id, $entry['comment']);
                    }

                    $this->changes->log('mark', [
                        'student_id' => $student->id,
                        'section_id' => $section->id,
                        'exam_period_id' => $period->id,
                        'subject_id' => $subject->id,
                    ], $old, $new, $user, $reason);
                }
            });
        } catch (UniqueConstraintViolationException) {
            // Someone else created a mark or report for one of these students at the same moment.
            throw new RecordChangedException([]);
        }
    }

    /**
     * When the mark or comment was last saved, and by whom.
     *
     * @return array{0: CarbonInterface|null, 1: string|null}
     */
    private function lastChange(?AssessmentResult $result, ?ReportComment $comment): array
    {
        $resultAt = $result?->updated_at;
        $commentAt = $comment?->updated_at;

        if ($resultAt && (! $commentAt || $resultAt->gte($commentAt))) {
            return [$resultAt, $result->enteredBy?->name];
        }

        return [$commentAt, $comment?->author?->name];
    }

    /**
     * Correction history for one student's mark and comment, newest first.
     *
     * @return list<array<string, mixed>>
     */
    public function history(Student $student, ExamPeriod $period, Subject $subject): array
    {
        return $this->changes->history('mark', [
            'student_id' => $student->id,
            'exam_period_id' => $period->id,
            'subject_id' => $subject->id,
        ]);
    }

    /**
     * @param  Collection<int, Student>  $students
     * @return array<int, true>
     */
    public function studentsWithHistory(Collection $students, ExamPeriod $period, Subject $subject): array
    {
        return $this->changes->studentsWithHistory('mark', $students->pluck('id')->all(), [
            'exam_period_id' => $period->id,
            'subject_id' => $subject->id,
        ]);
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

    private function saveMark(User $user, Student $student, Subject $subject, ExamPeriod $period, ?AssessmentResult $result, ?float $mark, bool $notAssessed): void
    {
        if ($mark === null && ! $notAssessed) {
            if ($result) {
                $result->delete();
                $this->audit->deleted('assessment_result', $result);
            }

            return;
        }

        if ($result) {
            $result->mark = $mark;
            $result->not_assessed = $notAssessed;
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
            'not_assessed' => $notAssessed,
            'max_mark' => $period->max_mark,
            'entered_by' => $user->id,
        ]);
        $this->audit->created('assessment_result', $result);
    }

    /**
     * Whether marks and comments for this student may still change. In a
     * closed (earlier) year, only on a report the Main Admin reopened.
     */
    public function isOpen(Section $section, ?MonthlyReport $report, ?bool $closedYear = null): bool
    {
        $closedYear ??= $section->academicYear->isClosed();
        if (! $report) {
            return ! $closedYear;
        }

        return $report->status->isEditableByTeacher() && ($report->revision > 0 || ! $closedYear);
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
