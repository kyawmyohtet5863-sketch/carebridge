<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One version of the school's publishing rule: may someone publish a report
 * they prepared themselves? Rows are only ever added; the last one applies.
 */
#[Fillable(['allows_own_reports', 'reason', 'created_by'])]
class PublicationPolicy extends Model
{
    protected function casts(): array
    {
        return ['allows_own_reports' => 'boolean'];
    }

    public static function current(): self
    {
        return self::query()->orderByDesc('id')->firstOrFail();
    }

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
