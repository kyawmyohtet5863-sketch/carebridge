<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One weekly lesson: a teacher assignment on a weekday (ISO, 1 = Monday) in a lesson period. */
#[Fillable(['section_id', 'teacher_assignment_id', 'lesson_period_id', 'weekday'])]
class TimetableLesson extends Model
{
    protected function casts(): array
    {
        return ['weekday' => 'integer'];
    }

    /** @return BelongsTo<Section, $this> */
    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    /** @return BelongsTo<TeacherAssignment, $this> */
    public function assignment(): BelongsTo
    {
        return $this->belongsTo(TeacherAssignment::class, 'teacher_assignment_id');
    }

    /** @return BelongsTo<LessonPeriod, $this> */
    public function period(): BelongsTo
    {
        return $this->belongsTo(LessonPeriod::class, 'lesson_period_id');
    }
}
