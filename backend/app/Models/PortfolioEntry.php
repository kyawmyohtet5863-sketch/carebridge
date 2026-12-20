<?php

namespace App\Models;

use App\Enums\PortfolioContext;
use App\Enums\PortfolioKind;
use App\Enums\PortfolioStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One growth portfolio entry. Only the content is fillable: status, sharing
 * and revision fields change only through PortfolioService, which records
 * every step.
 */
#[Fillable([
    'kind', 'context', 'occurred_on', 'title', 'observation', 'interpretation', 'student_words', 'next_step',
])]
class PortfolioEntry extends Model
{
    use HasUuids;

    /** The fields an author writes; a change to one of them after sharing is a revision. */
    public const CONTENT = [
        'kind', 'context', 'occurred_on', 'title', 'observation', 'interpretation', 'student_words', 'next_step',
    ];

    protected $attributes = [
        'status' => 'draft',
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
            'kind' => PortfolioKind::class,
            'context' => PortfolioContext::class,
            'status' => PortfolioStatus::class,
            'occurred_on' => 'date:Y-m-d',
            'revision' => 'integer',
            'revised_at' => 'datetime',
            'student_agreed_at' => 'datetime',
            'first_shared_at' => 'datetime',
            'shared_at' => 'datetime',
            'withdrawn_at' => 'datetime',
        ];
    }

    public function isAuthor(User $user): bool
    {
        return $this->author_id === $user->id;
    }

    /** Shared at least once, even if withdrawn since: no longer only the author's. */
    public function wasShared(): bool
    {
        return $this->first_shared_at !== null;
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    /**
     * The people the author chose. Being listed is necessary but not enough:
     * see PortfolioService::canRead().
     *
     * @return BelongsToMany<User, $this>
     */
    public function audience(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'portfolio_entry_audiences')->withTimestamps();
    }

    /** Earlier shared versions. @return HasMany<PortfolioEntryRevision, $this> */
    public function revisions(): HasMany
    {
        return $this->hasMany(PortfolioEntryRevision::class);
    }
}
