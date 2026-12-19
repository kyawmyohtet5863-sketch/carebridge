<?php

namespace App\Services;

use App\Models\SchoolSetting;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Throwable;

/**
 * The school's time. Moments are stored in UTC; which day one belongs to, and
 * what "today" is, follow the school's timezone, not the server's or the
 * reader's. Read once per request; saving the setting reads it again.
 */
class SchoolClock
{
    private ?string $timezone = null;

    public function timezone(): string
    {
        return $this->timezone ??= SchoolSetting::current()->timezone;
    }

    /** Called when the setting is saved. */
    public function forget(): void
    {
        $this->timezone = null;
    }

    /** The start of today at the school. */
    public function today(): CarbonImmutable
    {
        return CarbonImmutable::now($this->timezone())->startOfDay();
    }

    /** A moment as the school's clock shows it. */
    public function local(CarbonInterface|string $moment): CarbonImmutable
    {
        return CarbonImmutable::parse($moment)->setTimezone($this->timezone());
    }

    /**
     * A date and time sent by a client, in UTC. Without a timezone of its own
     * it means the school's time: "2026-12-31 23:59:59" is the last second of
     * that day at the school. Anything unreadable is returned for validation
     * to refuse.
     */
    public function toUtc(mixed $value): mixed
    {
        if (! is_string($value) || trim($value) === '') {
            return $value;
        }
        try {
            return CarbonImmutable::parse($value, $this->timezone())->utc()->toIso8601ZuluString();
        } catch (Throwable) {
            return $value;
        }
    }
}
