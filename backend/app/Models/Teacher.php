<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'staff_number'])]
class Teacher extends Model
{
    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<TeacherAssignment, $this> */
    public function assignments(): HasMany
    {
        return $this->hasMany(TeacherAssignment::class);
    }

    /** True when the teacher has an active assignment for this section and subject. */
    public function isAssignedTo(int $sectionId, int $subjectId): bool
    {
        return $this->assignments()
            ->where('is_active', true)
            ->where('section_id', $sectionId)
            ->where('subject_id', $subjectId)
            ->exists();
    }
}
