<?php

namespace App\Models;

use App\Services\SchoolClock;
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

    /**
     * The year in effect: the one the Main Admin marked current, or else the
     * latest year that has started (school time). Teachers' own lists show
     * its sections only, as students' current classes follow the same rule
     * (Student::currentEnrollment).
     */
    public static function inEffect(): ?self
    {
        return static::where('is_current', true)->first()
            ?? static::where('starts_on', '<=', app(SchoolClock::class)->today()->toDateString())
                ->orderByDesc('starts_on')
                ->first();
    }

    /**
     * A year before the year in effect. Its reports are archived
     * (ReportArchive); its attendance and marks are closed: only the Main
     * Admin corrects attendance, with a reason, and marks change only for a
     * report the Main Admin reopened (MonthlyReport::isOpenForChanges).
     */
    public function isClosed(): bool
    {
        $inEffect = static::inEffect();

        return $inEffect !== null && $this->starts_on->lt($inEffect->starts_on);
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
