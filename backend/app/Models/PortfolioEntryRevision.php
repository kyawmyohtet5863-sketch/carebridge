<?php

namespace App\Models;

use App\Enums\PortfolioContext;
use App\Enums\PortfolioKind;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An earlier, shared version of a growth entry. Written only by
 * PortfolioService when a revision replaces it; never changed afterwards.
 */
class PortfolioEntryRevision extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'kind' => PortfolioKind::class,
            'context' => PortfolioContext::class,
            'occurred_on' => 'date',
            'made_at' => 'datetime',
            'replaced_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<PortfolioEntry, $this> */
    public function entry(): BelongsTo
    {
        return $this->belongsTo(PortfolioEntry::class, 'portfolio_entry_id');
    }
}
