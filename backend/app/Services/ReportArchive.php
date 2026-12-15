<?php

namespace App\Services;

use App\Enums\ReportStatus;
use App\Models\AcademicYear;
use App\Models\MonthlyReport;

/**
 * Published -> Archived (planning report v1.1, section 5). A published report
 * is archived once its year is before the year in effect
 * (AcademicYear::inEffect), and published again if that year comes back into
 * effect. Families and staff keep reading archived reports; only the Main
 * Admin may reopen one for a correction (ReportService::reopen).
 *
 * Run when the year in effect may have changed (a year is made current or
 * its dates change) and when a report is published.
 */
class ReportArchive
{
    /** @return array{archived: int, restored: int} */
    public function sync(): array
    {
        $cutoff = AcademicYear::inEffect()?->starts_on;

        $toArchive = $cutoff === null ? collect() : MonthlyReport::query()
            ->where('status', ReportStatus::Published)
            ->whereHas('section.academicYear', fn ($q) => $q->where('starts_on', '<', $cutoff))
            ->pluck('id');
        $toRestore = MonthlyReport::query()
            ->where('status', ReportStatus::Archived)
            ->when($cutoff !== null, fn ($q) => $q->whereHas('section.academicYear', fn ($q) => $q->where('starts_on', '>=', $cutoff)))
            ->pluck('id');

        foreach ($toArchive->chunk(500) as $ids) {
            MonthlyReport::whereKey($ids)->update(['status' => ReportStatus::Archived]);
        }
        foreach ($toRestore->chunk(500) as $ids) {
            MonthlyReport::whereKey($ids)->update(['status' => ReportStatus::Published]);
        }

        return ['archived' => $toArchive->count(), 'restored' => $toRestore->count()];
    }

    /** Is this report's year before the year in effect? */
    public function belongsToPastYear(MonthlyReport $report): bool
    {
        $cutoff = AcademicYear::inEffect()?->starts_on;

        return $cutoff !== null && $report->section->academicYear->starts_on->lt($cutoff);
    }
}
