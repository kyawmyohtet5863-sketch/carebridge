<?php

namespace App\Models;

use App\Enums\LinkRequestStatus;
use App\Enums\VerificationMethod;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A guardian asking the school to link them to a child. It grants nothing by
 * itself: a verifier must approve it with evidence and a reason.
 */
#[Fillable([
    'guardian_id', 'claimed_student_number', 'claimed_student_name', 'claimed_date_of_birth',
    'relationship', 'guardian_note', 'student_id',
])]
class LinkRequest extends Model
{
    use HasUuids;

    protected $table = 'guardian_link_requests';

    protected $attributes = ['status' => 'pending'];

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
            'claimed_date_of_birth' => 'date',
            'status' => LinkRequestStatus::class,
            'verification_method' => VerificationMethod::class,
            'decided_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Guardian, $this> */
    public function guardian(): BelongsTo
    {
        return $this->belongsTo(Guardian::class);
    }

    /** The student whose number matched. Never shown to the guardian. */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<User, $this> */
    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
