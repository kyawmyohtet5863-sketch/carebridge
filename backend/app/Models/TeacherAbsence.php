<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * The days a teacher is away, both included.
 *
 * @property CarbonImmutable $starts_on
 * @property CarbonImmutable $ends_on
 */
#[Fillable(['teacher_id', 'starts_on', 'ends_on', 'note', 'recorded_by'])]
class TeacherAbsence extends Model
{
    protected function casts(): array
    {
        return ['starts_on' => 'immutable_date', 'ends_on' => 'immutable_date'];
    }

    /** @return BelongsTo<Teacher, $this> */
    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Teacher::class);
    }

    /** @return HasMany<LessonCover, $this> */
    public function covers(): HasMany
    {
        return $this->hasMany(LessonCover::class);
    }
}
