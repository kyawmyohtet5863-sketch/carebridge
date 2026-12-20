<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One published version of a report, never changed afterwards. A correction
 * is a new publication that `supersedes` the previous one, with the reason.
 */
#[Fillable(['monthly_report_id', 'revision', 'supersedes_id', 'correction_reason', 'published_by', 'published_at', 'publication_policy_id', 'own_report', 'snapshot'])]
class ReportPublication extends Model
{
    protected function casts(): array
    {
        return [
            'revision' => 'integer',
            'published_at' => 'datetime',
            'own_report' => 'boolean',
            'snapshot' => 'array',
        ];
    }

    /** @return BelongsTo<MonthlyReport, $this> */
    public function report(): BelongsTo
    {
        return $this->belongsTo(MonthlyReport::class, 'monthly_report_id');
    }

    /**
     * The snapshot in its current shape: versions published before a field
     * existed get its default, so readers (family view, PDF) need no checks.
     *
     * @return array<string, mixed>
     */
    public function presentedSnapshot(): array
    {
        $snapshot = $this->snapshot;

        return [
            ...$snapshot,
            // Published before "not assessed" or grades existed.
            'subjects' => array_map(fn (array $row) => ['not_assessed' => false, 'grade' => null, ...$row], $snapshot['subjects'] ?? []),
            'grade_bands' => $snapshot['grade_bands'] ?? [],
            // Published before corrections existed.
            'correction' => $snapshot['correction'] ?? null,
        ];
    }

    /** Guardians who confirmed receiving this version. @return HasMany<ReportReceipt, $this> */
    public function receipts(): HasMany
    {
        return $this->hasMany(ReportReceipt::class);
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
