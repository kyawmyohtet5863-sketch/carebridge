<?php

namespace App\Models;

use App\Enums\UserRole;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One version of the school's portfolio sharing rule: whom an author may
 * share an entry with, and who is ticked in advance when they share. Rows
 * are only ever added; the last one applies to sharing from then on.
 */
#[Fillable(['share_with_guardians', 'share_with_teachers', 'preselect', 'reason', 'created_by'])]
class PortfolioPolicy extends Model
{
    public const PRESELECT = ['none', 'family', 'everyone'];

    protected function casts(): array
    {
        return ['share_with_guardians' => 'boolean', 'share_with_teachers' => 'boolean'];
    }

    public static function current(): self
    {
        return self::query()->orderByDesc('id')->firstOrFail();
    }

    /** May an entry be shared with someone in this role of the circle? */
    public function allows(string $role): bool
    {
        return match ($role) {
            UserRole::Guardian->value => $this->share_with_guardians,
            UserRole::Teacher->value => $this->share_with_teachers,
            default => false,
        };
    }

    /** Neither the family nor teachers: sharing is paused. */
    public function isPaused(): bool
    {
        return ! $this->share_with_guardians && ! $this->share_with_teachers;
    }

    /** @return array{guardians: bool, teachers: bool, preselect: string} */
    public function summary(): array
    {
        return [
            'guardians' => $this->share_with_guardians,
            'teachers' => $this->share_with_teachers,
            'preselect' => $this->preselect,
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
