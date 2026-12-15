<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Locale;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\AttendanceRecord;
use App\Models\Guardian;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\Student;
use App\Services\AttendanceService;
use App\Services\ReportPdf;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * Read-only views for parents and guardians (docs/ARCHITECTURE.md trust boundaries):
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
    ) {}

    /** GET /my/children */
    public function children(Request $request): JsonResponse
    {
        $guardian = $this->guardian($request);
        $children = $guardian->students()
            ->with('latestEnrollment.section.schoolClass', 'latestEnrollment.section.academicYear')
            ->withCount(['monthlyReports as published_reports_count' => fn ($q) => $q->visibleToGuardians()])
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $children->map(fn (Student $child) => [
                'id' => $child->public_id,
                'student_number' => $child->student_number,
                'name' => $child->name,
                'relationship' => $child->pivot->relationship,
                'is_active' => $child->is_active,
                'section' => $child->latestEnrollment?->section
                    ? new SectionResource($child->latestEnrollment->section)
                    : null,
                'published_reports_count' => $child->published_reports_count,
            ])->values(),
        ]);
    }

    /** GET /my/children/{student}/reports: published reports, newest exam period first. */
    public function reports(Request $request, string $student): JsonResponse
    {
        $child = $this->child($request, $student);

        $reports = MonthlyReport::query()
            ->visibleToGuardians()
            ->where('student_id', $child->id)
            ->join('exam_periods', 'exam_periods.id', '=', 'monthly_reports.exam_period_id')
            ->orderByDesc('exam_periods.starts_on')
            ->select('monthly_reports.*')
            ->with('examPeriod')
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
                ])->values(),
            ],
        ]);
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
        $child = $this->child($request, $student);
        $request->validate(['revision' => ['sometimes', 'integer', 'min:1']]);

        $monthly = MonthlyReport::query()
            ->visibleToGuardians()
            ->where('student_id', $child->id)
            ->where('public_id', $report)
            ->first();
        $publication = $monthly?->publications()
            ->when($request->has('revision'), fn ($q) => $q->where('revision', $request->integer('revision')))
            ->orderByDesc('revision')
            ->first();

        if (! $publication) {
            abort(404, 'Report not found.');
        }

        return [$monthly, $publication];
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
            ],
        ]);
    }

    private function guardian(Request $request): Guardian
    {
        $guardian = $request->user()->guardian;
        if (! $guardian) {
            abort(403, 'This account has no guardian profile.');
        }

        return $guardian;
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
