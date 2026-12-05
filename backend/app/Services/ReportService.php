<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\ReportStatus;
use App\Enums\UserRole;
use App\Models\AssessmentResult;
use App\Models\MonthlyReport;
use App\Models\ReportComment;
use App\Models\ReportPublication;
use App\Models\Section;
use App\Models\Subject;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The monthly report workflow:
 * - Teachers of the section (or administrators with `assessments.edit`) submit
 *   a report once every subject taught in the section has a mark, or is
 *   recorded as not assessed.
 * - Administrators with `reports.publish` publish a submitted report; those
 *   with `reports.review` return it with a reason.
 * - A returned report can be corrected and submitted again.
 * - Publishing stores a snapshot, so the published version can always be
 *   reproduced exactly.
 */
class ReportService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AttendanceService $attendance,
        private readonly AccessService $access,
    ) {}

    /**
     * Teachers with any active assignment in the section, and administrators
     * who may review, publish, or fill in (assessments.edit) its reports.
     */
    public function canView(User $user, Section $section): bool
    {
        return match ($user->role) {
            UserRole::MainAdmin, UserRole::SubAdmin => $this->access->can($user, Capability::ReportsReview, $section->id)
                || $this->access->can($user, Capability::ReportsPublish, $section->id)
                || $this->access->can($user, Capability::AssessmentsEdit, $section->id),
            UserRole::Teacher => (bool) $user->teacher?->teachesSection($section->id),
            default => false,
        };
    }

    /** Submitting is the teachers' step; administrators may submit with `assessments.edit`. */
    public function canSubmit(User $user, Section $section): bool
    {
        return match ($user->role) {
            UserRole::Teacher => (bool) $user->teacher?->teachesSection($section->id),
            UserRole::MainAdmin, UserRole::SubAdmin => $this->access->can($user, Capability::AssessmentsEdit, $section->id),
            default => false,
        };
    }

    public function canReturn(User $user, Section $section): bool
    {
        return $user->role->isAdministrator() && $this->access->can($user, Capability::ReportsReview, $section->id);
    }

    public function canPublish(User $user, Section $section): bool
    {
        return $user->role->isAdministrator() && $this->access->can($user, Capability::ReportsPublish, $section->id);
    }

    /**
     * Subjects taught in the section (active assignments): each needs a mark,
     * or to be recorded as not assessed, before the report can be submitted.
     *
     * @return Collection<int, Subject>
     */
    public function requiredSubjects(Section $section): Collection
    {
        return Subject::query()
            ->whereHas('teacherAssignments', fn ($q) => $q->where('section_id', $section->id)->where('is_active', true))
            ->orderBy('name')
            ->get();
    }

    /**
     * Results and subject comments for one report, one row per subject that is
     * either required or already has a mark or comment.
     *
     * @return list<array<string, mixed>>
     */
    public function subjectRows(MonthlyReport $report): array
    {
        $results = AssessmentResult::with(['subject', 'enteredBy'])
            ->where('student_id', $report->student_id)
            ->where('exam_period_id', $report->exam_period_id)
            ->get()
            ->keyBy('subject_id');
        $comments = $report->comments()->with(['subject', 'author'])->whereNotNull('subject_id')->get()->keyBy('subject_id');

        $subjects = $this->requiredSubjects($report->section)
            ->concat($results->pluck('subject'))
            ->concat($comments->pluck('subject'))
            ->unique('id')
            ->sortBy('name')
            ->values();

        $periodMax = (float) $report->examPeriod->max_mark;

        return $subjects->map(function (Subject $subject) use ($results, $comments, $periodMax) {
            $result = $results->get($subject->id);
            $comment = $comments->get($subject->id);

            return [
                'subject' => ['id' => $subject->id, 'code' => $subject->code, 'name' => $subject->name],
                'mark' => $result?->markValue(),
                'not_assessed' => (bool) $result?->not_assessed,
                'max_mark' => $result ? (float) $result->max_mark : $periodMax,
                'entered_by' => $result?->enteredBy->name,
                'comment' => $comment?->body,
                'comment_by' => $comment?->author->name,
            ];
        })->all();
    }

    public function generalComment(MonthlyReport $report): ?ReportComment
    {
        return $report->comments()->with('author')->whereNull('subject_id')->first();
    }

    /** @return list<string> names of required subjects with nothing recorded (no mark, not marked as not assessed) */
    public function missingSubjects(MonthlyReport $report): array
    {
        $marked = AssessmentResult::query()
            ->where('student_id', $report->student_id)
            ->where('exam_period_id', $report->exam_period_id)
            ->pluck('subject_id');

        return $this->requiredSubjects($report->section)
            ->reject(fn (Subject $s) => $marked->contains($s->id))
            ->pluck('name')
            ->values()
            ->all();
    }

    /** @return array{present: int, absent: int, late: int, leave: int} */
    public function attendance(MonthlyReport $report): array
    {
        $period = $report->examPeriod;
        $counts = $this->attendance->summary(
            collect([$report->student]),
            CarbonImmutable::parse($period->starts_on->toDateString()),
            CarbonImmutable::parse($period->ends_on->toDateString()),
        )->get($report->student_id, []);

        return [
            'present' => $counts['present'] ?? 0,
            'absent' => $counts['absent'] ?? 0,
            'late' => $counts['late'] ?? 0,
            'leave' => $counts['leave'] ?? 0,
        ];
    }

    public function submit(User $user, MonthlyReport $report): void
    {
        DB::transaction(function () use ($user, $report) {
            $report = $this->lock($report);
            $this->assertTransition($report, ReportStatus::Submitted);

            if ($missing = $this->missingSubjects($report)) {
                throw ValidationException::withMessages([
                    'report' => ['Marks are missing for: '.implode(', ', $missing).'.'],
                ]);
            }
            if ($this->requiredSubjects($report->section)->isEmpty()) {
                throw ValidationException::withMessages([
                    'report' => ['No subjects are assigned to this section yet.'],
                ]);
            }

            $report->status = ReportStatus::Submitted;
            $report->submitted_by = $user->id;
            $report->submitted_at = now();
            $report->save();
            $this->audit->updated('monthly_report', $report, 'submitted');
        });
    }

    public function return(User $user, MonthlyReport $report, string $reason): void
    {
        DB::transaction(function () use ($user, $report, $reason) {
            $report = $this->lock($report);
            $this->assertTransition($report, ReportStatus::Returned);

            $report->status = ReportStatus::Returned;
            $report->returned_by = $user->id;
            $report->returned_at = now();
            $report->return_reason = $reason;
            $report->save();
            $this->audit->updated('monthly_report', $report, 'returned');
        });
    }

    public function publish(User $user, MonthlyReport $report): void
    {
        DB::transaction(function () use ($user, $report) {
            $report = $this->lock($report);
            $this->assertTransition($report, ReportStatus::Published);

            $report->status = ReportStatus::Published;
            $report->revision++;
            $report->published_by = $user->id;
            $report->published_at = now();
            $report->save();

            $publication = ReportPublication::create([
                'monthly_report_id' => $report->id,
                'revision' => $report->revision,
                'published_by' => $user->id,
                'published_at' => $report->published_at,
                'snapshot' => $this->snapshot($report, $user),
            ]);

            $this->audit->updated('monthly_report', $report, 'published');
            $this->audit->created('report_publication', $publication);
        });
    }

    /**
     * Everything a guardian will see, frozen at publication time.
     *
     * @return array<string, mixed>
     */
    public function snapshot(MonthlyReport $report, User $publisher): array
    {
        $section = $report->section;
        $period = $report->examPeriod;
        $general = $this->generalComment($report);

        return [
            'revision' => $report->revision,
            'published_at' => $report->published_at->toIso8601String(),
            'published_by' => $publisher->name,
            'student' => [
                'id' => $report->student->public_id,
                'student_number' => $report->student->student_number,
                'name' => $report->student->name,
            ],
            'section' => [
                'class' => $section->schoolClass->name,
                'name' => $section->name,
                'academic_year' => $section->academicYear->name,
            ],
            'exam_period' => [
                'name' => $period->name,
                'starts_on' => $period->starts_on->toDateString(),
                'ends_on' => $period->ends_on->toDateString(),
            ],
            'subjects' => array_map(fn (array $row) => [
                'code' => $row['subject']['code'],
                'name' => $row['subject']['name'],
                'mark' => $row['mark'],
                'not_assessed' => $row['not_assessed'],
                'max_mark' => $row['max_mark'],
                'comment' => $row['comment'],
            ], $this->subjectRows($report)),
            'general_comment' => $general?->body,
            'attendance' => $this->attendance($report),
        ];
    }

    /** Re-read the report under a row lock so two workflow actions cannot race. */
    private function lock(MonthlyReport $report): MonthlyReport
    {
        return MonthlyReport::query()
            ->with(['student', 'section.schoolClass', 'section.academicYear', 'examPeriod'])
            ->lockForUpdate()
            ->findOrFail($report->id);
    }

    private function assertTransition(MonthlyReport $report, ReportStatus $next): void
    {
        if (! $report->status->canTransitionTo($next)) {
            throw ValidationException::withMessages([
                'report' => ["A {$report->status->value} report cannot be {$next->value}."],
            ]);
        }
    }
}
