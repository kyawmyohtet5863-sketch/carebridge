<?php

namespace App\Services;

use App\Models\SchoolClosure;
use App\Models\SchoolSetting;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Which days are school days (planning report v1.1, section 6: "distinguish
 * non-school days, missing records and absence"). A day is not a school day
 * when it is a weekly day off or inside a closure.
 */
class SchoolCalendar
{
    /** @return list<int> ISO weekdays, 1 = Monday ... 7 = Sunday */
    public function weeklyDaysOff(): array
    {
        return array_map(intval(...), SchoolSetting::current()->weekly_days_off ?? [6, 7]);
    }

    /**
     * Why there is no school on this day, or null on a school day.
     *
     * @return array{type: 'weekly'|'closure', name: ?string}|null
     */
    public function dayOff(CarbonImmutable $date): ?array
    {
        $closure = $this->closuresBetween($date, $date)->first();
        if ($closure) {
            return ['type' => 'closure', 'name' => $closure->name];
        }

        return in_array($date->dayOfWeekIso, $this->weeklyDaysOff(), true) ? ['type' => 'weekly', 'name' => null] : null;
    }

    /** @return Collection<int, SchoolClosure> closures with at least one day between the dates, in date order */
    public function closuresBetween(CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        return SchoolClosure::query()
            ->whereDate('starts_on', '<=', $to->toDateString())
            ->whereDate('ends_on', '>=', $from->toDateString())
            ->orderBy('starts_on')
            ->get();
    }
}
