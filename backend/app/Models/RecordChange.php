<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One entry in the correction history of an attendance record or a mark. */
#[Fillable([
    'kind', 'student_id', 'section_id', 'attendance_date', 'exam_period_id', 'subject_id',
    'old_values', 'new_values', 'reason', 'changed_by',
])]
class RecordChange extends Model
{
    public const UPDATED_AT = null;

    /** `attendance_date` stays a plain Y-m-d string so lookups by date match on every database. */
    protected function casts(): array
    {
        return [
            'old_values' => 'array',
            'new_values' => 'array',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function changer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by');
    }

    /** recorded, changed or removed */
    public function action(): string
    {
        return match (true) {
            $this->old_values === null => 'recorded',
            $this->new_values === null => 'removed',
            default => 'changed',
        };
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        return [
            'action' => $this->action(),
            'old' => $this->old_values,
            'new' => $this->new_values,
            'reason' => $this->reason,
            'changed_by' => $this->changer?->name,
            'changed_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
