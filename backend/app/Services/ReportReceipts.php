<?php

namespace App\Services;

use App\Models\Guardian;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\ReportReceipt;
use App\Models\Student;
use Illuminate\Support\Collection;

/**
 * Guardians confirm that they received a report (planning report v1.1,
 * section 3). It means receipt, not agreement: questions and corrections go
 * through family requests.
 *
 * - Each guardian confirms for themselves, one exact version. Guardians do
 *   not see each other's confirmations.
 * - Staff who may see the report see who confirmed, and which of the
 *   student's current guardians have not.
 */
class ReportReceipts
{
    /** Confirm the latest version. Confirming again keeps the first time. */
    public function confirm(Guardian $guardian, MonthlyReport $report, int $revision): ReportReceipt
    {
        $publication = $report->latestPublication;
        if ($publication->revision !== $revision) {
            abort(409, 'The school has published a newer version of this report. Please read it first.');
        }

        return ReportReceipt::createOrFirst(
            ['report_publication_id' => $publication->id, 'guardian_id' => $guardian->id],
            ['received_at' => now()],
        );
    }

    public function receivedAt(Guardian $guardian, ?ReportPublication $publication): ?string
    {
        return $publication?->receipts->firstWhere('guardian_id', $guardian->id)?->received_at->toIso8601String();
    }

    /** @return list<array{name: string, received_at: string}> everyone who confirmed this version, also former guardians */
    public function confirmations(ReportPublication $publication): array
    {
        return $publication->receipts->sortBy('received_at')->map(fn (ReportReceipt $r) => [
            'name' => $r->guardian->user->name,
            'received_at' => $r->received_at->toIso8601String(),
        ])->values()->all();
    }

    /** Current guardians with an active account who have not confirmed this version. @return list<string> names */
    public function waitingFor(Student $student, ReportPublication $publication): array
    {
        return $this->guardians($student)
            ->whereNotIn('id', $publication->receipts->pluck('guardian_id'))
            ->map(fn (Guardian $g) => $g->user->name)->sort()->values()->all();
    }

    /** For lists: how many of the student's current guardians confirmed. @return array{confirmed: int, guardians: int} */
    public function count(Student $student, ReportPublication $publication): array
    {
        $guardians = $this->guardians($student)->count();

        return ['confirmed' => $guardians - count($this->waitingFor($student, $publication)), 'guardians' => $guardians];
    }

    /** @return Collection<int, Guardian> */
    private function guardians(Student $student): Collection
    {
        $student->loadMissing('guardians.user');

        return $student->guardians->filter(fn (Guardian $g) => $g->user->is_active)->values();
    }
}
