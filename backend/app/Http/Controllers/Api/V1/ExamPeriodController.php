<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ExamPeriodRequest;
use App\Http\Requests\Api\V1\GradeBandsRequest;
use App\Http\Resources\ExamPeriodResource;
use App\Models\ExamPeriod;
use App\Services\AuditLogger;
use App\Services\GradeBands;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Administrators manage exam periods; teachers may read them to enter marks. */
class ExamPeriodController extends Controller
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly GradeBands $grades,
    ) {}

    /** GET /exam-periods?academic_year_id= (newest first) */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate(['academic_year_id' => ['sometimes', 'integer']]);

        $periods = ExamPeriod::with('academicYear')
            ->when($request->filled('academic_year_id'), fn ($q) => $q->where('academic_year_id', $request->integer('academic_year_id')))
            ->orderByDesc('starts_on')
            ->get();

        return ExamPeriodResource::collection($periods);
    }

    public function store(ExamPeriodRequest $request): ExamPeriodResource
    {
        $period = DB::transaction(function () use ($request) {
            $period = ExamPeriod::create($request->validated());
            $this->audit->created('exam_period', $period);

            return $period;
        });

        return new ExamPeriodResource($period->load('academicYear'));
    }

    public function show(ExamPeriod $examPeriod): ExamPeriodResource
    {
        return new ExamPeriodResource($examPeriod->load('academicYear'));
    }

    public function update(ExamPeriodRequest $request, ExamPeriod $examPeriod): ExamPeriodResource
    {
        DB::transaction(function () use ($request, $examPeriod) {
            $examPeriod->update($request->validated());
            $this->audit->updated('exam_period', $examPeriod);
        });

        return new ExamPeriodResource($examPeriod->load('academicYear'));
    }

    /** GET /exam-periods/{id}/grade-bands: the period with its grades, and whether they can still change. */
    public function gradeBands(ExamPeriod $examPeriod): JsonResponse
    {
        return response()->json(['data' => [
            'exam_period' => new ExamPeriodResource($examPeriod->load('academicYear')),
            'locked' => $this->grades->locked($examPeriod),
        ]]);
    }

    /** PUT /exam-periods/{id}/grade-bands { bands }: replaces all of them; an empty list removes them. */
    public function updateGradeBands(GradeBandsRequest $request, ExamPeriod $examPeriod): JsonResponse
    {
        $this->grades->save($examPeriod, $request->validated('bands'));

        return $this->gradeBands($examPeriod->refresh());
    }

    public function destroy(ExamPeriod $examPeriod): Response
    {
        if ($examPeriod->results()->exists() || $examPeriod->monthlyReports()->exists()) {
            abort(409, 'This exam period has marks or reports and cannot be deleted.');
        }

        DB::transaction(function () use ($examPeriod) {
            $examPeriod->delete();
            $this->audit->deleted('exam_period', $examPeriod);
        });

        return response()->noContent();
    }
}
