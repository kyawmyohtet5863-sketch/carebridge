<?php

namespace App\Models;

use App\Enums\VerificationMethod;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One guardian-student relationship, active or historical. A guardian can see
 * a student only through an active link: verified, not revoked, not expired.
 * Guardian::students() and Student::guardians() return active links only.
 */
#[Fillable([
    'guardian_id', 'student_id', 'relationship', 'verification_method', 'verification_reason',
    'verified_by', 'verified_at', 'link_request_id', 'expires_at',
])]
class GuardianLink extends Model
{
    protected $table = 'guardian_students';

    protected function casts(): array
    {
        return [
            'verification_method' => VerificationMethod::class,
            'verified_at' => 'datetime',
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    /** Not revoked and not expired, right now. */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('guardian_students.revoked_at')
            ->where(fn ($q) => $q->whereNull('guardian_students.expires_at')
                ->orWhere('guardian_students.expires_at', '>', now()));
    }

    public function isActive(): bool
    {
        return $this->revoked_at === null && ($this->expires_at === null || $this->expires_at->isFuture());
    }

    /** active, expired, or revoked */
    public function state(): string
    {
        return match (true) {
            $this->revoked_at !== null => 'revoked',
            $this->expires_at !== null && ! $this->expires_at->isFuture() => 'expired',
            default => 'active',
        };
    }

    /** @return BelongsTo<Guardian, $this> */
    public function guardian(): BelongsTo
    {
        return $this->belongsTo(Guardian::class);
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<User, $this> */
    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    /** @return BelongsTo<User, $this> */
    public function revoker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }
}
