<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Locale;
use App\Enums\ReportStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ReopenReportRequest;
use App\Http\Requests\Api\V1\ReturnReportRequest;
use App\Http\Resources\ExamPeriodResource;
use App\Http\Resources\SectionResource;
use App\Models\AssessmentResult;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use App\Services\ReportPdf;
use App\Services\ReportReceipts;
use App\Services\ReportService;
use App\Services\ResultsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class MonthlyReportController extends Controller
{
    public function __construct(
        private readonly ReportService $reports,
        private readonly ResultsService $results,
        private readonly ReportPdf $pdf,
        private readonly ReportReceipts $receipts,
    ) {}

    /**
     * GET /monthly-reports?section_id=1&exam_period_id=1
     * One row per enrolled student: their report's status (null if nothing has
     * been entered yet) and how many required subjects have a result recorded
     * (a mark, or not assessed).
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'section_id' => ['required', 'integer'],
            'exam_period_id' => ['required', 'integer'],
        ]);

        $section = Section::with(['schoolClass', 'academicYear'])->find($request->integer('section_id'));
        $period = ExamPeriod::find($request->integer('exam_period_id'));
        if (! $section || ! $period) {
            abort(404, 'Section or exam period not found.');
        }
        $this->authorizeSection($request->user(), $section);
        $this->results->assertPeriodMatches($section, $period);

        $students = $this->results->students($section);
        $reports = $this->results->reportsFor($students, $period);
        $reports->loadMissing('latestPublication.receipts');
        $students->loadMissing('guardians.user');
        $required = $this->reports->requiredSubjects($section)->pluck('id');
        $markCounts = AssessmentResult::query()
            ->selectRaw('student_id, COUNT(*) as total')
            ->whereIn('student_id', $students->pluck('id'))
            ->where('exam_period_id', $period->id)
            ->whereIn('subject_id', $required)
            ->groupBy('student_id')
            ->pluck('total', 'student_id');

        return response()->json([
            'data' => [
                'section' => new SectionResource($section),
                'exam_period' => new ExamPeriodResource($period),
                'subjects_required' => $required->count(),
                'students' => $students->map(function (Student $student) use ($reports, $markCounts) {
                    $report = $reports->get($student->id);

                    return [
                        'id' => $student->public_id,
                        'student_number' => $student->student_number,
                        'name' => $student->name,
                        'marks_entered' => (int) ($markCounts[$student->id] ?? 0),
                        'report' => $report ? [
                            'id' => $report->public_id,
                            'status' => $report->status->value,
                            'revision' => $report->revision,
                        ] : null,
                        // How many current guardians confirmed the latest published version.
                        'receipts' => $report?->latestPublication
                            ? $this->receipts->count($student, $report->latestPublication)
                            : null,
                    ];
                })->values(),
            ],
        ]);
    }

    /** GET /monthly-reports/{report}: everything on the report, with the actions this user may take. */
    public function show(Request $request, MonthlyReport $report): JsonResponse
    {
        $this->authorizeSection($request->user(), $report->section);

        return $this->detail($request->user(), $report);
    }

    /** PUT /monthly-reports/{report}/comment { body }: the general comment. Blank removes it. */
    public function comment(Request $request, MonthlyReport $report): JsonResponse
    {
        if (! $this->reports->canSubmit($request->user(), $report->section)) {
            abort(403, 'You may not change reports for this section.');
        }
        $data = $request->validate(['body' => ['present', 'nullable', 'string', 'max:2000']]);

        if (! $report->status->isEditableByTeacher()) {
            abort(409, "This report is {$report->status->value} and can no longer be changed.");
        }
        if (! $report->isOpenForChanges()) {
            abort(409, "{$report->section->academicYear->name} is closed. Only a report the Main Admin reopens can change.");
        }

        $this->results->saveComment($request->user(), $report, null, $data['body']);

        return $this->detail($request->user(), $report);
    }

    /** POST /monthly-reports/{report}/submit: send for approval. */
    public function submit(Request $request, MonthlyReport $report): JsonResponse
    {
        if (! $this->reports->canSubmit($request->user(), $report->section)) {
            abort(403, 'You may not submit reports for this section.');
        }
        $this->reports->submit($request->user(), $report);

        return $this->detail($request->user(), $report);
    }

    /** POST /monthly-reports/{report}/return { reason }: send back to teachers for correction. */
    public function return(ReturnReportRequest $request, MonthlyReport $report): JsonResponse
    {
        if (! $this->reports->canReturn($request->user(), $report->section)) {
            abort(403, 'You may not return reports for this section.');
        }
        $this->reports->return($request->user(), $report, $request->validated('reason'));

        return $this->detail($request->user(), $report);
    }

    /**
     * POST /monthly-reports/{report}/reopen { reason }: correct a published report.
     * It goes back to the teachers; families keep the published version until
     * the correction is published as a new one. An archived report (an
     * earlier year) only by the Main Admin.
     */
    public function reopen(ReopenReportRequest $request, MonthlyReport $report): JsonResponse
    {
        if (! $this->reports->canReturn($request->user(), $report->section)) {
            abort(403, 'You may not reopen reports for this section.');
        }
        $this->reports->reopen($request->user(), $report, $request->validated('reason'));

        return $this->detail($request->user(), $report);
    }

    /** POST /monthly-reports/{report}/publish: make visible to guardians. */
    public function publish(Request $request, MonthlyReport $report): JsonResponse
    {
        if (! $this->reports->canPublish($request->user(), $report->section)) {
            abort(403, 'You may not publish reports for this section.');
        }
        $this->reports->publish($request->user(), $report);

        return $this->detail($request->user(), $report);
    }

    /**
     * GET /monthly-reports/{report}/pdf?revision=1&lang=my
     * A published version as a PDF, for staff who may see the report; a
     * Sub-admin also needs `reports.export`. Only published versions are exported, so drafts never leave the system as files.
     */
    public function pdf(Request $request, MonthlyReport $report): Response
    {
        $this->authorizeSection($request->user(), $report->section);
        if (! $this->reports->canExport($request->user(), $report->section)) {
            abort(403, 'You may read reports for this section, but not download them.');
        }
        $request->validate([
            'revision' => ['sometimes', 'integer', 'min:1'],
            'lang' => ['sometimes', Rule::enum(Locale::class)],
        ]);

        $publication = $report->publications()
            ->when($request->has('revision'), fn ($q) => $q->where('revision', $request->integer('revision')))
            ->orderByDesc('revision')
            ->first();
        if (! $publication) {
            abort(404, 'This report has not been published yet.');
        }

        return $this->pdf->download($publication, $this->pdf->localeFor($request->user(), $request->query('lang')));
    }

    private function authorizeSection(User $user, Section $section): void
    {
        if (! $this->reports->canView($user, $section)) {
            abort(403, 'You are not assigned to this section.');
        }
    }

    private function detail(User $user, MonthlyReport $report): JsonResponse
    {
        $report = $report->fresh([
            'student', 'section.schoolClass', 'section.academicYear', 'examPeriod',
            'submitter', 'returner', 'publisher',
        ]);
        $publications = $report->publications()->with('publisher', 'receipts.guardian.user')->orderByDesc('revision')->get();
        $status = $report->status;
        $section = $report->section;
        $general = $this->reports->generalComment($report);
        $missing = $this->reports->missingSubjects($report);
        $publishable = $status->canTransitionTo(ReportStatus::Published) && $this->reports->canPublish($user, $section);
        $ownBlocked = $publishable && $this->reports->ownReportBlocked($user, $report);

        return response()->json([
            'data' => [
                'id' => $report->public_id,
                'status' => $status->value,
                'revision' => $report->revision,
                'student' => [
                    'id' => $report->student->public_id,
                    'student_number' => $report->student->student_number,
                    'name' => $report->student->name,
                ],
                'section' => new SectionResource($report->section),
                'exam_period' => new ExamPeriodResource($report->examPeriod),
                'subjects' => $this->reports->subjectRows($report),
                'general_comment' => $general?->body,
                'general_comment_by' => $general?->author->name,
                'attendance' => $this->reports->attendance($report),
                'missing_subjects' => $missing,
                'submitted_by' => $report->submitter?->name,
                'submitted_at' => $report->submitted_at?->toIso8601String(),
                'returned_by' => $report->returner?->name,
                'returned_at' => $report->returned_at?->toIso8601String(),
                'return_reason' => $report->return_reason,
                'published_by' => $report->publisher?->name,
                'published_at' => $report->published_at?->toIso8601String(),
                // Set while a published report is being corrected.
                'correction_reason' => $report->correction_reason,
                'publications' => $publications
                    ->map(fn (ReportPublication $p) => [
                        'revision' => $p->revision,
                        'published_at' => $p->published_at->toIso8601String(),
                        'published_by' => $p->publisher->name,
                        'correction_reason' => $p->correction_reason,
                        // The publisher also prepared it, which the school's rule allowed. Null: from before the rule.
                        'own_report' => $p->own_report,
                        'receipts' => $this->receipts->confirmations($p),
                    ])->values(),
                // Current guardians who have not confirmed the latest version. They may well have read it.
                'waiting_for_receipt' => $publications->isEmpty()
                    ? []
                    : $this->receipts->waitingFor($report->student, $publications->first()),
                // What this user can do now; the server checks again on every action.
                'can' => [
                    'edit' => $report->isOpenForChanges() && $this->reports->canSubmit($user, $section),
                    'submit' => $report->isOpenForChanges() && $missing === []
                        && $this->reports->canSubmit($user, $section)
                        && $this->reports->requiredSubjects($section)->isNotEmpty(),
                    'return' => $status === ReportStatus::Submitted && $this->reports->canReturn($user, $section),
                    // Archived reports (an earlier year): the Main Admin only.
                    'reopen' => ($status === ReportStatus::Published
                        || ($status === ReportStatus::Archived && $user->role === UserRole::MainAdmin))
                        && $this->reports->canReturn($user, $section),
                    'publish' => $publishable && ! $ownBlocked,
                    'export' => $publications->isNotEmpty() && $this->reports->canExport($user, $section),
                ],
                // Why someone who may publish in this section cannot publish this report.
                'publish_blocked' => $ownBlocked ? 'own_report' : null,
            ],
        ]);
    }
}
