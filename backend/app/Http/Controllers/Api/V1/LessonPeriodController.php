<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Models\LessonPeriod;
use App\Services\AuditLogger;
use App\Services\SafeDelete;
use App\Services\Timetable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * The school's lesson times, the same every school day. Anyone in the
 * Administration panel may read them; changing them needs `settings.academic`.
 */
class LessonPeriodController extends Controller
{
    public function __construct(
        private readonly Timetable $timetable,
        private readonly AuditLogger $audit,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->timetable->periods()]);
    }

    /** POST /lesson-periods { name, starts_at: "08:00", ends_at: "08:45" } */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($data) {
            $this->assertNoOverlap($data);
            $this->audit->created('lesson_period', LessonPeriod::create($data));
        });

        return $this->index()->setStatusCode(201);
    }

    /** PUT /lesson-periods/{lesson_period}: lessons planned in it move with the time. */
    public function update(Request $request, LessonPeriod $lessonPeriod): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($data, $lessonPeriod) {
            $this->assertNoOverlap($data, $lessonPeriod);
            $lessonPeriod->update($data);
            $this->audit->updated('lesson_period', $lessonPeriod);
        });

        return $this->index();
    }

    public function destroy(LessonPeriod $lessonPeriod): Response
    {
        SafeDelete::run(function () use ($lessonPeriod) {
            $lessonPeriod->delete();
            $this->audit->deleted('lesson_period', $lessonPeriod);
        }, 'This lesson time is used in the timetable or by a covered lesson. Take its lessons out first, or change the time instead.');

        return response()->noContent();
    }

    /** @return array{name: string, starts_at: string, ends_at: string} */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:50'],
            'starts_at' => ['required', 'date_format:H:i'],
            'ends_at' => ['required', 'date_format:H:i'],
        ]);
        // HH:MM compares correctly as text.
        if ($data['ends_at'] <= $data['starts_at']) {
            throw CodedValidationException::withCodes(['ends_at' => ['lesson_period_end', 'The end must be later than the start.']]);
        }

        return $data;
    }

    /** @param array{name: string, starts_at: string, ends_at: string} $data */
    private function assertNoOverlap(array $data, ?LessonPeriod $except = null): void
    {
        $other = LessonPeriod::query()
            ->when($except, fn ($q) => $q->whereKeyNot($except->id))
            ->where('starts_at', '<', $data['ends_at'])
            ->where('ends_at', '>', $data['starts_at'])
            ->first();
        if ($other) {
            throw CodedValidationException::withCodes(['starts_at' => ['lesson_period_overlap',
                "These times overlap {$other->name} ({$other->starts_at} to {$other->ends_at})."]]);
        }
    }
}
