<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SchoolSetting;
use App\Services\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * The school's timezone (planning report v1.1, section 6). Main Admin only.
 * It decides which day "today" is and how moments are shown; what is stored
 * never changes.
 */
class SchoolTimezoneController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** GET /school/timezone: the setting, and every timezone with its time now, so a change can be previewed. */
    public function show(): JsonResponse
    {
        return $this->present();
    }

    /** PUT /school/timezone { timezone } */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate(['timezone' => ['required', 'string', Rule::in(timezone_identifiers_list())]]);

        DB::transaction(function () use ($request, $data) {
            $settings = SchoolSetting::current();
            if ($settings->timezone === $data['timezone']) {
                return;
            }
            $settings->timezone = $data['timezone'];
            $settings->updated_by = $request->user()->id;
            $settings->save();
            $this->audit->updated('school_setting', $settings);
        });

        return $this->present();
    }

    private function present(): JsonResponse
    {
        $current = SchoolSetting::current()->timezone;
        $now = CarbonImmutable::now();

        return response()->json(['data' => [
            'timezone' => $current,
            // An older name from the server's configuration stays choosable while it is in use.
            'options' => collect(timezone_identifiers_list())->push($current)->unique()->sort()->values()
                ->map(fn (string $id) => ['id' => $id, 'now' => $now->setTimezone($id)->toIso8601String()]),
        ]]);
    }
}
