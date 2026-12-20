<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'phone'])]
class Guardian extends Model
{
    /** URLs identify a guardian by their account's public UUID, never the integer id. */
    public function resolveRouteBinding($value, $field = null): ?self
    {
        return $this->whereHas('user', fn ($q) => $q->where('public_id', $value))->first();
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Children this guardian may see right now: active links only (verified,
     * not revoked, not expired). History is in links().
     *
     * @return BelongsToMany<Student, $this>
     */
    public function students(): BelongsToMany
    {
        return $this->belongsToMany(Student::class, 'guardian_students')
            ->withPivot('relationship', 'verification_method', 'verified_at', 'expires_at')
            ->withTimestamps()
            ->wherePivotNull('revoked_at')
            ->where(fn ($q) => $q->whereNull('guardian_students.expires_at')
                ->orWhere('guardian_students.expires_at', '>', now()));
    }

    /** Every link, including revoked and expired ones. @return HasMany<GuardianLink, $this> */
    public function links(): HasMany
    {
        return $this->hasMany(GuardianLink::class);
    }

    public function isLinkedTo(Student $student): bool
    {
        return $this->students()->whereKey($student->getKey())->exists();
    }
}
