<?php

namespace App\Models;

use App\Services\SchoolClock;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['student_number', 'name', 'date_of_birth', 'is_active'])]
class Student extends Model
{
    use HasUuids;

    protected $attributes = ['is_active' => true];

    public function uniqueIds(): array
    {
        return ['public_id'];
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'is_active' => 'boolean',
        ];
    }

    /** @return HasMany<Enrollment, $this> */
    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class);
    }

    /**
     * The student's current class: their enrollment in the year the Main Admin
     * marked current, or else their latest year that does not start after it.
     * With no year marked current, their latest year that has started (school
     * time). Enrollments in later years can be prepared in advance: they give
     * nobody access until their year is marked current.
     *
     * @return HasOne<Enrollment, $this>
     */
    public function currentEnrollment(): HasOne
    {
        // Compared as the database stores dates, so both sides use one format.
        $today = app(SchoolClock::class)->today()->format((new AcademicYear)->getDateFormat());

        return $this->hasOne(Enrollment::class)->ofMany(
            ['year_starts_on' => 'max'],
            fn ($query) => $query->where(
                'enrollments.year_starts_on',
                '<=',
                fn ($cutoff) => $cutoff->from('academic_years')
                    ->selectRaw('coalesce(max(starts_on), ?)', [$today])
                    ->where('is_current', true),
            ),
        );
    }

    /**
     * Guardians who may see this student right now: active links only.
     * History is in guardianLinks().
     *
     * @return BelongsToMany<Guardian, $this>
     */
    public function guardians(): BelongsToMany
    {
        return $this->belongsToMany(Guardian::class, 'guardian_students')
            ->withPivot('relationship', 'verification_method', 'verified_at', 'expires_at')
            ->withTimestamps()
            ->wherePivotNull('revoked_at')
            ->where(fn ($q) => $q->whereNull('guardian_students.expires_at')
                ->orWhere('guardian_students.expires_at', '>', now()));
    }

    /** Every link, including revoked and expired ones. @return HasMany<GuardianLink, $this> */
    public function guardianLinks(): HasMany
    {
        return $this->hasMany(GuardianLink::class);
    }

    /** @return HasMany<AttendanceRecord, $this> */
    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceRecord::class);
    }

    /** @return HasMany<AssessmentResult, $this> */
    public function assessmentResults(): HasMany
    {
        return $this->hasMany(AssessmentResult::class);
    }

    /** @return HasMany<MonthlyReport, $this> */
    public function monthlyReports(): HasMany
    {
        return $this->hasMany(MonthlyReport::class);
    }
}
