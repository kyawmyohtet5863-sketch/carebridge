<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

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

    /** @return BelongsToMany<Student, $this> */
    public function students(): BelongsToMany
    {
        return $this->belongsToMany(Student::class, 'guardian_students')
            ->withPivot('relationship')
            ->withTimestamps();
    }

    public function isLinkedTo(Student $student): bool
    {
        return $this->students()->whereKey($student->getKey())->exists();
    }
}
