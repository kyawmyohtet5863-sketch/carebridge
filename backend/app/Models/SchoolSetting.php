<?php

namespace App\Models;

use App\Enums\Locale;
use App\Services\SchoolClock;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Settings for the single pilot school: one row, created by its migration. */
class SchoolSetting extends Model
{
    protected function casts(): array
    {
        return ['default_locale' => Locale::class, 'weekly_days_off' => 'array'];
    }

    protected static function booted(): void
    {
        static::saved(fn () => app(SchoolClock::class)->forget());
    }

    public static function current(): self
    {
        return self::query()->orderBy('id')->firstOrFail();
    }

    /** @return BelongsTo<User, $this> */
    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
