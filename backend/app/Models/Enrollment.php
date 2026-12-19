<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['student_id', 'section_id', 'academic_year_id'])]
class Enrollment extends Model
{
    protected static function booted(): void
    {
        // Keep the copy of the year's start date in step (see Student::currentEnrollment).
        static::saving(function (Enrollment $enrollment) {
            if ($enrollment->isDirty('academic_year_id') || $enrollment->year_starts_on === null) {
                $enrollment->year_starts_on = AcademicYear::find($enrollment->academic_year_id)?->starts_on;
            }
        });
    }

    protected function casts(): array
    {
        return ['year_starts_on' => 'date'];
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<Section, $this> */
    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    /** @return BelongsTo<AcademicYear, $this> */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class);
    }
}
