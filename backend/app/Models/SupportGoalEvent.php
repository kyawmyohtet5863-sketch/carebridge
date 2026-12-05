<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One step on a support goal's timeline. Append-only: rows are created, never updated. */
#[Fillable(['support_goal_id', 'user_id', 'type', 'body', 'details', 'revision'])]
class SupportGoalEvent extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'revision' => 'integer',
        ];
    }

    /** @return BelongsTo<SupportGoal, $this> */
    public function goal(): BelongsTo
    {
        return $this->belongsTo(SupportGoal::class, 'support_goal_id');
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
