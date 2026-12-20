<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Models\SchoolClosure;
use App\Models\SchoolSetting;
use App\Services\AuditLogger;
use App\Services\SchoolCalendar;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * The school calendar: weekly days off and closures. Anyone in the
 * Administration panel may read it; changing it needs `settings.academic`.
 * Existing attendance is never changed: a day that becomes a day off keeps
 * what was recorded, and only new saves are refused.
 */
class SchoolCalendarController extends Controller
{
    public function __construct(
        private readonly SchoolCalendar $calendar,
        private readonly AuditLogger $audit,
    ) {}

    /** GET /calendar */
    public function show(): JsonResponse
    {
        return $this->present();
    }

    /** PUT /calendar/weekly-days-off { days: [6, 7] } */
    public function updateWeeklyDaysOff(Request $request): JsonResponse
    {
        $data = $request->validate([
            // At least one school day a week.
            'days' => ['present', 'array', 'max:6'],
            'days.*' => ['integer', 'between:1,7', 'distinct'],
        ]);
        $days = array_values(array_unique(array_map(intval(...), $data['days'])));
        sort($days);

        $settings = SchoolSetting::current();
        $settings->weekly_days_off = $days;
        $settings->updated_by = $request->user()->id;
        DB::transaction(function () use ($settings) {
            $settings->save();
            $this->audit->updated('school_setting', $settings);
        });

        return $this->present();
    }

    /** POST /calendar/closures { name, starts_on, ends_on } */
    public function storeClosure(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:starts_on'],
        ], ['ends_on.after_or_equal' => 'The last day cannot be before the first day.']);
        $from = CarbonImmutable::createFromFormat('!Y-m-d', $data['starts_on']);
        $to = CarbonImmutable::createFromFormat('!Y-m-d', $data['ends_on']);
        if ($from->diffInDays($to) > 365) {
            throw CodedValidationException::withCodes(['ends_on' => ['closure_too_long', 'A closure can last one year at most.']]);
        }

        DB::transaction(function () use ($request, $data, $from, $to) {
            $overlap = $this->calendar->closuresBetween($from, $to)->first();
            if ($overlap) {
                throw CodedValidationException::withCodes(['starts_on' => [
                    'closure_overlap', "These dates overlap \"{$overlap->name}\". Change or delete that one instead.",
                ]]);
            }
            $closure = SchoolClosure::create([...$data, 'created_by' => $request->user()->id]);
            $this->audit->created('school_closure', $closure);
        });

        return $this->present(201);
    }

    /** DELETE /calendar/closures/{closure} */
    public function destroyClosure(SchoolClosure $closure): Response
    {
        DB::transaction(function () use ($closure) {
            $closure->delete();
            $this->audit->deleted('school_closure', $closure);
        });

        return response()->noContent();
    }

    private function present(int $status = 200): JsonResponse
    {
        return response()->json(['data' => [
            'weekly_days_off' => $this->calendar->weeklyDaysOff(),
            'closures' => SchoolClosure::query()->orderBy('starts_on')->get()->map(fn (SchoolClosure $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'starts_on' => $c->starts_on->toDateString(),
                'ends_on' => $c->ends_on->toDateString(),
            ])->all(),
        ]], $status);
    }
}
