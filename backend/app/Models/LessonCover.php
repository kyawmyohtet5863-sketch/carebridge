<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A teacher taking one lesson of an absent colleague on one date.
 *
 * @property CarbonImmutable $date
 */
#[Fillable(['teacher_absence_id', 'date', 'section_id', 'subject_id', 'lesson_period_id', 'teacher_id', 'assigned_by'])]
class LessonCover extends Model
{
    protected function casts(): array
    {
        return ['date' => 'immutable_date'];
    }

    /** @return BelongsTo<TeacherAbsence, $this> */
    public function absence(): BelongsTo
    {
        return $this->belongsTo(TeacherAbsence::class, 'teacher_absence_id');
    }

    /** @return BelongsTo<Section, $this> */
    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    /** @return BelongsTo<Subject, $this> */
    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    /** @return BelongsTo<LessonPeriod, $this> */
    public function period(): BelongsTo
    {
        return $this->belongsTo(LessonPeriod::class, 'lesson_period_id');
    }

    /** @return BelongsTo<Teacher, $this> */
    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Teacher::class);
    }
}
