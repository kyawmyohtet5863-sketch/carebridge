<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One published version of a report, never changed afterwards. A correction
 * is a new publication that `supersedes` the previous one, with the reason.
 */
#[Fillable(['monthly_report_id', 'revision', 'supersedes_id', 'correction_reason', 'published_by', 'published_at', 'snapshot'])]
class ReportPublication extends Model
{
    protected function casts(): array
    {
        return [
            'revision' => 'integer',
            'published_at' => 'datetime',
            'snapshot' => 'array',
        ];
    }

    /** @return BelongsTo<MonthlyReport, $this> */
    public function report(): BelongsTo
    {
        return $this->belongsTo(MonthlyReport::class, 'monthly_report_id');
    }

    /** @return BelongsTo<self, $this> */
    public function supersedes(): BelongsTo
    {
        return $this->belongsTo(self::class, 'supersedes_id');
    }

    /** @return BelongsTo<User, $this> */
    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }
}
