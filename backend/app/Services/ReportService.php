<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\ReportStatus;
use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Models\AssessmentResult;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\PublicationPolicy;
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
 * - Nobody publishes a report they prepared themselves, unless the school's
 *   publishing rule allows it (PublicationPolicy).
 * - A returned report can be corrected and submitted again.
 * - Publishing stores a snapshot, so the published version can always be
 *   reproduced exactly.
 * - A published report is never changed. Administrators with `reports.review`
 *   reopen it for correction with a reason; once corrected, submitted and
 *   published again, the new version supersedes the old one and carries the
 *   reason (planning report v1.1, section 5).
 */
class ReportService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AttendanceService $attendance,
        private readonly AccessService $access,
        private readonly GradeBands $grades,
        private readonly ReportArchive $archive,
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

    /**
     * Downloading published reports as files, for someone who may see them.
     * A separate grant for Sub-admins (planning report v1.1, section 4).
     */
    public function canExport(User $user, Section $section): bool
    {
        return $this->canView($user, $section)
            && (! $user->role->isAdministrator() || $this->access->can($user, Capability::ReportsExport, $section->id));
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
     * Did this person prepare the report: submit it, or last save any mark or
     * comment now in it? Returning or reopening a report is reviewing, not
     * preparing.
     */
    public function isOwnReport(User $user, MonthlyReport $report): bool
    {
        return $report->submitted_by === $user->id
            || AssessmentResult::query()
                ->where('student_id', $report->student_id)
                ->where('exam_period_id', $report->exam_period_id)
                ->where('entered_by', $user->id)
                ->exists()
            || $report->comments()->where('author_id', $user->id)->exists();
    }

    /** Would the publishing rule stop this person from publishing this report? */
    public function ownReportBlocked(User $user, MonthlyReport $report): bool
    {
        return ! PublicationPolicy::current()->allows_own_reports && $this->isOwnReport($user, $report);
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
        $bands = $report->examPeriod->grade_bands;

        return $subjects->map(function (Subject $subject) use ($results, $comments, $periodMax, $bands) {
            $result = $results->get($subject->id);
            $comment = $comments->get($subject->id);

            return [
                'subject' => ['id' => $subject->id, 'code' => $subject->code, 'name' => $subject->name],
                'mark' => $result?->markValue(),
                'not_assessed' => (bool) $result?->not_assessed,
                'max_mark' => $result ? (float) $result->max_mark : $periodMax,
                'grade' => $result ? $this->grades->gradeFor($bands, $result->markValue(), (float) $result->max_mark) : null,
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
            if (! $report->isOpenForChanges()) {
                throw CodedValidationException::withCodes(['report' => ['year_closed',
                    "{$report->section->academicYear->name} is closed. Only a report the Main Admin reopens can be submitted."]]);
            }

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
            // A published report is reopened instead: see reopen().
            if ($report->status !== ReportStatus::Submitted) {
                throw ValidationException::withMessages([
                    'report' => ["A {$report->status->value} report cannot be returned."],
                ]);
            }

            $report->status = ReportStatus::Returned;
            $report->returned_by = $user->id;
            $report->returned_at = now();
            $report->return_reason = $reason;
            $report->save();
            $this->audit->updated('monthly_report', $report, 'returned');
        });
    }

    /**
     * Reopen a published report for correction. Teachers can then change its
     * marks and comments and submit it again. Families keep seeing the
     * published version until the correction is published.
     */
    public function reopen(User $user, MonthlyReport $report, string $reason): void
    {
        DB::transaction(function () use ($user, $report, $reason) {
            $report = $this->lock($report);
            if (! in_array($report->status, [ReportStatus::Published, ReportStatus::Archived], true)) {
                throw ValidationException::withMessages([
                    'report' => ['Only a published report can be reopened for correction.'],
                ]);
            }
            // Last year's reports are closed: correcting one is the Main Admin's decision.
            if ($report->status === ReportStatus::Archived && $user->role !== UserRole::MainAdmin) {
                abort(403, 'Only the Main Admin can reopen an archived report.');
            }

            $report->status = ReportStatus::Returned;
            $report->returned_by = $user->id;
            $report->returned_at = now();
            $report->return_reason = $reason;
            $report->correction_reason = $reason;
            $report->save();
            $this->audit->updated('monthly_report', $report, 'reopened');
        });
    }

    public function publish(User $user, MonthlyReport $report): void
    {
        DB::transaction(function () use ($user, $report) {
            $report = $this->lock($report);
            $this->assertTransition($report, ReportStatus::Published);

            $policy = PublicationPolicy::current();
            $own = $this->isOwnReport($user, $report);
            if ($own && ! $policy->allows_own_reports) {
                throw CodedValidationException::withCodes(['report' => [
                    'own_report', 'You prepared part of this report, so someone else needs to publish it.',
                ]]);
            }

            // Read under a lock GradeBands also takes, so the grades cannot change meanwhile.
            $report->setRelation('examPeriod', ExamPeriod::query()->lockForUpdate()->findOrFail($report->exam_period_id));

            // A report published before is being corrected: link the versions.
            $previous = $report->publications()->orderByDesc('revision')->first();
            $correctionReason = $previous ? $report->correction_reason : null;

            $report->status = ReportStatus::Published;
            $report->revision++;
            $report->published_by = $user->id;
            $report->published_at = now();
            $report->correction_reason = null;
            $report->save();

            $publication = ReportPublication::create([
                'monthly_report_id' => $report->id,
                'revision' => $report->revision,
                'supersedes_id' => $previous?->id,
                'correction_reason' => $correctionReason,
                'published_by' => $user->id,
                'published_at' => $report->published_at,
                'publication_policy_id' => $policy->id,
                'own_report' => $own,
                'snapshot' => $this->snapshot($report, $user, $previous, $correctionReason),
            ]);

            $this->audit->updated('monthly_report', $report, 'published');
            $this->audit->created('report_publication', $publication);

            // A correction to last year's report goes straight back to the archive.
            if ($this->archive->belongsToPastYear($report)) {
                $report->status = ReportStatus::Archived;
                $report->save();
            }
        });
    }

    /**
     * Everything a guardian will see, frozen at publication time.
     *
     * @return array<string, mixed>
     */
    public function snapshot(MonthlyReport $report, User $publisher, ?ReportPublication $supersedes = null, ?string $correctionReason = null): array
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
                'grade' => $row['grade'],
                'comment' => $row['comment'],
            ], $this->subjectRows($report)),
            // What the grades mean in this version; empty when the period has none.
            'grade_bands' => $period->grade_bands ?? [],
            'general_comment' => $general?->body,
            'attendance' => $this->attendance($report),
            // Set when this version corrects an earlier one; families see why.
            'correction' => $supersedes ? [
                'reason' => $correctionReason,
                'replaces_revision' => $supersedes->revision,
                'replaces_published_at' => $supersedes->published_at->toIso8601String(),
            ] : null,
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
