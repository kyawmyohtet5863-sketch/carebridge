<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['monthly_report_id', 'revision', 'published_by', 'published_at', 'snapshot'])]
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

    /** @return BelongsTo<User, $this> */
    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }
}
