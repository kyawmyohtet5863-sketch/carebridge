<?php

namespace App\Models;

use App\Enums\FamilyRequestOutcome;
use App\Enums\FamilyRequestStatus;
use App\Enums\FamilyRequestTopic;
use App\Enums\FamilyRequestType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A family's request to the school. Only what the guardian wrote is fillable:
 * owner, status and outcome change only through FamilyRequestService.
 */
#[Fillable(['type', 'topic', 'related_on', 'details'])]
class FamilyRequest extends Model
{
    use HasUuids;

    protected $attributes = ['status' => 'submitted'];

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
            'type' => FamilyRequestType::class,
            'topic' => FamilyRequestTopic::class,
            'status' => FamilyRequestStatus::class,
            'outcome' => FamilyRequestOutcome::class,
            'related_on' => 'date:Y-m-d',
            'taken_at' => 'datetime',
            'resolved_at' => 'datetime',
            'withdrawn_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<Guardian, $this> */
    public function guardian(): BelongsTo
    {
        return $this->belongsTo(Guardian::class);
    }

    /** Who at the school is handling it. @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }
}
