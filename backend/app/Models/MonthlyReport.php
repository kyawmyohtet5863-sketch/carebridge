<?php

namespace App\Models;

use App\Enums\ReportStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Workflow fields (status, submitted_*, returned_*, published_*, revision) are
 * deliberately not fillable: they must only change through the publishing service.
 */
#[Fillable(['student_id', 'section_id', 'exam_period_id'])]
class MonthlyReport extends Model
{
    use HasUuids;

    protected $attributes = [
        'status' => 'draft',
        'revision' => 0,
    ];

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
            'status' => ReportStatus::class,
            'revision' => 'integer',
            'submitted_at' => 'datetime',
            'returned_at' => 'datetime',
            'published_at' => 'datetime',
        ];
    }

    /**
     * Only reports a guardian is allowed to see: those published at least once.
     * Guardians read the publications, so a report reopened for correction
     * still shows its last published version.
     */
    public function scopeVisibleToGuardians(Builder $query): void
    {
        $query->whereHas('publications');
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /**
     * Whether teachers may still change marks and comments. In a closed
     * (earlier) year only a published report the Main Admin reopened for a
     * correction is open (revision > 0 and back in the teachers' hands).
     */
    public function isOpenForChanges(): bool
    {
        return $this->status->isEditableByTeacher()
            && ($this->revision > 0 || ! $this->section->academicYear->isClosed());
    }

    /** @return BelongsTo<Section, $this> */
    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    /** @return BelongsTo<ExamPeriod, $this> */
    public function examPeriod(): BelongsTo
    {
        return $this->belongsTo(ExamPeriod::class);
    }

    /** @return BelongsTo<User, $this> */
    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    /** @return BelongsTo<User, $this> */
    public function returner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'returned_by');
    }

    /** @return BelongsTo<User, $this> */
    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }

    /** @return HasMany<ReportComment, $this> */
    public function comments(): HasMany
    {
        return $this->hasMany(ReportComment::class);
    }

    /** @return HasMany<ReportPublication, $this> */
    public function publications(): HasMany
    {
        return $this->hasMany(ReportPublication::class);
    }

    /** What families see by default. @return HasOne<ReportPublication, $this> */
    public function latestPublication(): HasOne
    {
        return $this->hasOne(ReportPublication::class)->latestOfMany('revision');
    }
}
