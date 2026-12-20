<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * What happens to one lesson of an absent teacher on one date: a colleague
 * takes it, or it is cancelled (no teacher).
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

    /** What the school decided, in words for the audit log. */
    public function decision(): string
    {
        return $this->teacher ? $this->teacher->user->name : 'cancelled';
    }

    /** False when the covering teacher's account was switched off before the day came. Past covers stay. */
    public function counts(CarbonImmutable $today): bool
    {
        return $this->teacher === null || $this->teacher->user->is_active || $this->date->toDateString() < $today->toDateString();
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
