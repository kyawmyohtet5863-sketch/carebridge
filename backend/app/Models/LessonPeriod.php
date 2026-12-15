<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A lesson time, such as "Period 1", 08:00 to 08:45: the same every school day. */
#[Fillable(['name', 'starts_at', 'ends_at'])]
class LessonPeriod extends Model
{
    /** @return HasMany<TimetableLesson, $this> */
    public function lessons(): HasMany
    {
        return $this->hasMany(TimetableLesson::class);
    }
}
