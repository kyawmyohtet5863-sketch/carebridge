<?php

namespace App\Models;

use App\Enums\SupportGoalStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One support goal. Only the plan is fillable: status and revision change
 * only through SupportService, which adds an event for every step.
 */
#[Fillable(['title', 'student_preference', 'action', 'follow_up_on'])]
class SupportGoal extends Model
{
    use HasUuids;

    /** The fields a revision may change, with the responsible adult. */
    public const PLAN = ['title', 'student_preference', 'action', 'follow_up_on', 'responsible_user_id'];

    protected $attributes = [
        'status' => 'proposed',
        'revision' => 1,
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
            'status' => SupportGoalStatus::class,
            'follow_up_on' => 'date:Y-m-d',
            'revision' => 'integer',
        ];
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<User, $this> */
    public function proposer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'proposed_by');
    }

    /** @return BelongsTo<User, $this> */
    public function responsible(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responsible_user_id');
    }

    /** The timeline, oldest first. @return HasMany<SupportGoalEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(SupportGoalEvent::class)->orderBy('id');
    }
}
