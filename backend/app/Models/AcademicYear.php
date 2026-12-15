<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'starts_on', 'ends_on', 'is_current'])]
class AcademicYear extends Model
{
    protected $attributes = ['is_current' => false];

    protected static function booted(): void
    {
        // Enrollments copy the start date (see Student::currentEnrollment).
        static::updated(function (AcademicYear $year) {
            if ($year->wasChanged('starts_on')) {
                Enrollment::where('academic_year_id', $year->id)->update(['year_starts_on' => $year->getAttributes()['starts_on']]);
            }
        });
    }

    protected function casts(): array
    {
        return [
            'starts_on' => 'date',
            'ends_on' => 'date',
            'is_current' => 'boolean',
        ];
    }

    /** @return HasMany<Section, $this> */
    public function sections(): HasMany
    {
        return $this->hasMany(Section::class);
    }

    /** @return HasMany<ExamPeriod, $this> */
    public function examPeriods(): HasMany
    {
        return $this->hasMany(ExamPeriod::class);
    }
}
