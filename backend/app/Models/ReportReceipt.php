<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Who confirmed receiving which version, and when. Never changed or removed: it is its own history. */
#[Fillable(['report_publication_id', 'guardian_id', 'received_at'])]
class ReportReceipt extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['received_at' => 'datetime'];
    }

    /** @return BelongsTo<Guardian, $this> */
    public function guardian(): BelongsTo
    {
        return $this->belongsTo(Guardian::class);
    }
}
