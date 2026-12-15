<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\FamilyRequestStatus;
use App\Enums\Locale;
use App\Enums\ReportStatus;
use App\Enums\SupportGoalStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\AttendanceRecord;
use App\Models\FamilyRequest;
use App\Models\Guardian;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\SchoolClosure;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\FamilyTimetable;
use App\Services\ReportPdf;
use App\Services\ReportReceipts;
use App\Services\SchoolCalendar;
use App\Services\SeenMarkers;
use App\Services\StudentCircle;
use App\Services\SupportService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * What parents and guardians see, and their confirmation that they received a
 * report (docs/ARCHITECTURE.md trust boundaries):
 * - The guardian always comes from the token, never from the request.
 * - Only children linked in guardian_students. Any other child is a 404, so
 *   the response does not reveal whether the student exists.
 * - Only published (or archived) reports, and always the published snapshot,
 *   never the live marks.
 */
class ParentPortalController extends Controller
{
    public function __construct(
        private readonly AttendanceService $attendance,
        private readonly ReportPdf $pdf,
        private readonly ReportReceipts $receipts,
        private readonly SeenMarkers $seen,
    ) {}

    /** GET /my/children */
    public function children(Request $request): JsonResponse
    {
        $guardian = $this->guardian($request);
        $children = $guardian->students()
            ->with('currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear')
            ->withCount([
                'monthlyReports as published_reports_count' => fn ($q) => $q->visibleToGuardians(),
                'monthlyReports as new_reports_count' => fn ($q) => $q->whereHas(
                    'latestPublication',
                    fn ($p) => $p->whereDoesntHave('receipts', fn ($r) => $r->where('guardian_id', $guardian->id)),
                ),
            ])
            ->orderBy('name')
            ->get();
        $goals = $this->openGoals($request, $children->pluck('id')->all());
        $news = $this->news($request->user(), $guardian, $children);

        return response()->json([
            'data' => $children->map(fn (Student $child) => [
                'id' => $child->public_id,
                'student_number' => $child->student_number,
                'name' => $child->name,
                'relationship' => $child->pivot->relationship,
                'is_active' => $child->is_active,
                'section' => $child->currentEnrollment?->section
                    ? new SectionResource($child->currentEnrollment->section)
                    : null,
                'published_reports_count' => $child->published_reports_count,
                // Their latest version is not yet confirmed by this guardian.
                'new_reports_count' => $child->new_reports_count,
                // Support goals (planning report v1.1, section 3: "agreed next steps").
                'next_steps' => $goals->get($child->id)['next_steps'] ?? [],
                'goals_to_answer' => $goals->get($child->id)['to_answer'] ?? 0,
                // Newly shared since the guardian last looked (planning report v1.1, section 3).
                'new_entries' => $news[$child->id]['entries'],
                'new_answers' => $news[$child->id]['answers'],
            ])->values(),
        ]);
    }

    /**
     * Open support goals of the children whose circle this guardian is in:
     * the agreed next steps (agreed, active or being reviewed), soonest
     * follow-up first, and how many goals wait for this guardian's agreement.
     *
     * @param  list<int>  $childIds
     * @return Collection<int, array{next_steps: list<array<string, mixed>>, to_answer: int}>
     */
    private function openGoals(Request $request, array $childIds): Collection
    {
        $user = $request->user();
        $inCircle = app(StudentCircle::class)->studentsFor($user)->whereKey($childIds)->pluck('students.id');
        $support = app(SupportService::class);
        $steps = [SupportGoalStatus::Agreed, SupportGoalStatus::Active, SupportGoalStatus::Reviewed];

        return SupportGoal::query()
            ->with('responsible')
            ->whereIn('student_id', $inCircle)
            ->whereIn('status', [SupportGoalStatus::Proposed, ...$steps])
            ->orderBy('follow_up_on')
            ->get()
            ->groupBy('student_id')
            ->map(fn ($goals) => [
                'next_steps' => $goals->filter(fn (SupportGoal $g) => in_array($g->status, $steps, true))
                    ->map(fn (SupportGoal $g) => [
                        'id' => $g->public_id,
                        'title' => $g->title,
                        'action' => $g->action,
                        'responsible' => $g->responsible?->name,
                        'responsible_is_you' => $g->responsible_user_id === $user->id,
                        'follow_up_on' => $g->follow_up_on?->toDateString(),
                        'status' => $g->status->value,
                    ])->values()->all(),
                'to_answer' => $goals->filter(fn (SupportGoal $g) => $support->abilities($user, $g)['agree'])->count(),
            ]);
    }

    /** GET /my/children/{student}/reports: published reports with their marks, newest exam period first. */
    public function reports(Request $request, string $student): JsonResponse
    {
        $child = $this->child($request, $student);

        $reports = MonthlyReport::query()
            ->visibleToGuardians()
            ->where('student_id', $child->id)
            ->join('exam_periods', 'exam_periods.id', '=', 'monthly_reports.exam_period_id')
            ->orderByDesc('exam_periods.starts_on')
            ->select('monthly_reports.*')
            ->with('examPeriod', 'latestPublication.receipts')
            ->get();

        return response()->json([
            'data' => [
                'student' => $this->childSummary($child),
                'reports' => $reports->map(fn (MonthlyReport $report) => [
                    'id' => $report->public_id,
                    'exam_period' => [
                        'name' => $report->examPeriod->name,
                        'starts_on' => $report->examPeriod->starts_on->toDateString(),
                        'ends_on' => $report->examPeriod->ends_on->toDateString(),
                    ],
                    'revision' => $report->revision,
                    'published_at' => $report->published_at?->toIso8601String(),
                    'received_at' => $this->receipts->receivedAt($this->guardian($request), $report->latestPublication),
                    // From an earlier school year; still the school's record.
                    'archived' => $report->status === ReportStatus::Archived,
                    ...$this->publishedMarks($report->latestPublication),
                ])->values(),
            ],
        ]);
    }

    /**
     * The marks as published, for the family's month-by-month view: from the
     * latest version's snapshot, never the live marks.
     *
     * @return array{academic_year: string, subjects: list<array<string, mixed>>}
     */
    private function publishedMarks(ReportPublication $publication): array
    {
        $snapshot = $publication->presentedSnapshot();

        return [
            'academic_year' => $snapshot['section']['academic_year'],
            'subjects' => array_map(
                fn (array $s) => Arr::only($s, ['code', 'name', 'mark', 'not_assessed', 'max_mark']),
                $snapshot['subjects'],
            ),
        ];
    }

    /**
     * GET /my/children/{student}/reports/{report}?revision=1
     * The latest published version, or an earlier one by revision number.
     * A corrected version says what it replaces and why.
     */
    public function report(Request $request, string $student, string $report): JsonResponse
    {
        [$monthly, $publication] = $this->publication($request, $student, $report);

        return response()->json([
            'data' => [
                'id' => $monthly->public_id,
                ...$publication->presentedSnapshot(),
                // When this guardian confirmed this version; never another guardian's.
                'received_at' => $this->receipts->receivedAt($this->guardian($request), $publication),
                'archived' => $monthly->status === ReportStatus::Archived,
                // Earlier versions exist when a report was corrected and published again.
                'latest_revision' => $monthly->publications()->max('revision'),
                'revisions' => $monthly->publications()->orderByDesc('revision')->get()
                    ->map(fn (ReportPublication $p) => [
                        'revision' => $p->revision,
                        'published_at' => $p->published_at->toIso8601String(),
                        'correction_reason' => $p->correction_reason,
                    ])->values(),
            ],
        ]);
    }

    /**
     * POST /my/children/{student}/reports/{report}/receipt { revision }
     * "I received this report": receipt, not agreement. `revision` is the version
     * on screen; a 409 if the school has published a newer one.
     */
    public function confirmReceipt(Request $request, string $student, string $report): JsonResponse
    {
        $data = $request->validate(['revision' => ['required', 'integer', 'min:1']]);
        $receipt = $this->receipts->confirm(
            $this->guardian($request),
            $this->visibleReport($request, $student, $report),
            (int) $data['revision'],
        );

        return response()->json(['data' => ['received_at' => $receipt->received_at->toIso8601String()]]);
    }

    /**
     * GET /my/children/{student}/reports/{report}/pdf?revision=1&lang=my
     * The same version as on screen, as a PDF, with labels in the reader's language.
     */
    public function reportPdf(Request $request, string $student, string $report): Response
    {
        $request->validate(['lang' => ['sometimes', Rule::enum(Locale::class)]]);
        [, $publication] = $this->publication($request, $student, $report);

        return $this->pdf->download($publication, $this->pdf->localeFor($request->user(), $request->query('lang')));
    }

    /**
     * One of the guardian's own children's published versions: the latest,
     * or `?revision=`. Anything else is a 404, so nothing is revealed.
     *
     * @return array{0: MonthlyReport, 1: ReportPublication}
     */
    private function publication(Request $request, string $student, string $report): array
    {
        $request->validate(['revision' => ['sometimes', 'integer', 'min:1']]);
        $monthly = $this->visibleReport($request, $student, $report);
        $publication = $monthly->publications()
            ->when($request->has('revision'), fn ($q) => $q->where('revision', $request->integer('revision')))
            ->orderByDesc('revision')
            ->first();

        if (! $publication) {
            abort(404, 'Report not found.');
        }

        return [$monthly, $publication];
    }

    /** A report of the guardian's own child that has been published, or 404. */
    private function visibleReport(Request $request, string $student, string $report): MonthlyReport
    {
        $child = $this->child($request, $student);
        $monthly = MonthlyReport::query()
            ->visibleToGuardians()
            ->where('student_id', $child->id)
            ->where('public_id', $report)
            ->first();
        if (! $monthly) {
            abort(404, 'Report not found.');
        }

        return $monthly;
    }

    /**
     * GET /my/children/{student}/attendance?month=2026-11
     * Day-by-day status and totals for one month (default: the current month
     * in the school's timezone). Teachers' remarks are not shown to guardians.
     */
    public function attendance(Request $request, string $student): JsonResponse
    {
        $request->validate(['month' => ['sometimes', 'date_format:Y-m']]);
        $child = $this->child($request, $student);

        $from = $request->filled('month')
            ? CarbonImmutable::createFromFormat('!Y-m', $request->string('month'))
            : $this->attendance->today()->startOfMonth();
        $to = $from->endOfMonth()->startOfDay();

        $records = AttendanceRecord::query()
            ->where('student_id', $child->id)
            ->whereDate('attendance_date', '>=', $from->toDateString())
            ->whereDate('attendance_date', '<=', $to->toDateString())
            ->orderBy('attendance_date')
            ->get();

        $totals = ['present' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0];
        foreach ($records as $record) {
            $totals[$record->status->value]++;
        }

        return response()->json([
            'data' => [
                'student' => $this->childSummary($child),
                'month' => $from->format('Y-m'),
                'totals' => $totals,
                'days' => $records->map(fn (AttendanceRecord $r) => [
                    'date' => $r->attendance_date->toDateString(),
                    'status' => $r->status->value,
                ])->values(),
                // Holidays and closures this month, so a day without a record is not a worry.
                'closures' => app(SchoolCalendar::class)->closuresBetween($from, $to)->map(fn (SchoolClosure $c) => [
                    'name' => $c->name,
                    'starts_on' => $c->starts_on->toDateString(),
                    'ends_on' => $c->ends_on->toDateString(),
                ])->values(),
            ],
        ]);
    }

    /**
     * GET /my/children/{student}/timetable?week=this|next
     * The child's current class's lessons, day by day (FamilyTimetable).
     * `section` is null, and there are no days, without a current class.
     */
    public function timetable(Request $request, string $student, FamilyTimetable $timetable): JsonResponse
    {
        $request->validate(['week' => ['sometimes', 'in:this,next']]);
        $child = $this->child($request, $student);
        $section = $child->is_active
            ? $child->currentEnrollment?->section?->loadMissing('schoolClass', 'academicYear')
            : null;
        $today = $this->attendance->today();

        return response()->json(['data' => [
            'student' => $this->childSummary($child),
            'section' => $section ? new SectionResource($section) : null,
            'today' => $today->toDateString(),
            'days' => $section ? $timetable->week($section, $request->query('week') === 'next' ? $today->addWeek() : $today) : [],
        ]]);
    }

    private function guardian(Request $request): Guardian
    {
        $guardian = $request->user()->guardian;
        if (! $guardian) {
            abort(403, 'This account has no guardian profile.');
        }

        return $guardian;
    }

    /**
     * Per child: growth entries shared with (or changed for) this guardian
     * since they last opened the child's portfolio, and answers to their
     * requests about the child since they last opened their requests.
     *
     * @param  Collection<int, Student>  $children
     * @return array<int, array{entries: int, answers: int}>
     */
    private function news(User $user, Guardian $guardian, Collection $children): array
    {
        $answersSince = $this->seen->lastSeen($user, SeenMarkers::REQUESTS);
        // Growth entries are for current students only (StudentCircle).
        $entries = $this->seen->newEntries($user, $children->where('is_active', true));
        $answers = FamilyRequest::query()
            ->where('guardian_id', $guardian->id)
            ->whereIn('student_id', $children->pluck('id'))
            ->where('status', FamilyRequestStatus::Resolved)
            ->when($answersSince, fn ($q) => $q->where('resolved_at', '>', $answersSince))
            ->selectRaw('student_id, count(*) as n')
            ->groupBy('student_id')
            ->pluck('n', 'student_id');

        return $children->mapWithKeys(fn (Student $child) => [$child->id => [
            'entries' => $entries[$child->id] ?? 0,
            'answers' => (int) ($answers[$child->id] ?? 0),
        ]])->all();
    }

    /** A child linked to the signed-in guardian, or 404. */
    private function child(Request $request, string $publicId): Student
    {
        $child = $this->guardian($request)->students()->where('students.public_id', $publicId)->first();
        if (! $child) {
            abort(404, 'Student not found.');
        }

        return $child;
    }

    /** @return array<string, mixed> */
    private function childSummary(Student $child): array
    {
        return ['id' => $child->public_id, 'student_number' => $child->student_number, 'name' => $child->name];
    }
}
