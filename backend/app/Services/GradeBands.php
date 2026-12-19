<?php

namespace App\Services;

use App\Exceptions\CodedValidationException;
use App\Models\ExamPeriod;
use App\Models\ReportPublication;
use Illuminate\Support\Facades\DB;

/**
 * A school's own grades for an exam period (planning report v1.1, section 6).
 *
 * - None are built in. Without them, reports show marks only.
 * - A grade belongs to one subject's mark. There is no overall grade, and a
 *   subject that was not assessed has none.
 * - Published versions keep the grades they were published with. Once a
 *   report of the period is published the bands cannot change, so all its
 *   families are graded by the same rule.
 */
class GradeBands
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function locked(ExamPeriod $period): bool
    {
        return ReportPublication::query()->whereHas('report', fn ($q) => $q->where('exam_period_id', $period->id))->exists();
    }

    /** @param list<array{grade: string, min_percent: int|float|string, meaning?: string|null}> $bands */
    public function save(ExamPeriod $period, array $bands): void
    {
        $bands = collect($bands)->map(fn (array $band) => [
            'grade' => trim($band['grade']),
            'min_percent' => (float) $band['min_percent'],
            'meaning' => ($band['meaning'] ?? null) ?: null,
        ])->sortByDesc('min_percent')->values()->all();

        if ($bands !== [] && end($bands)['min_percent'] !== 0.0) {
            throw CodedValidationException::withCodes(['bands' => [
                'grade_bands_lowest', 'The lowest grade must start at 0%, so every mark has a grade.',
            ]]);
        }

        DB::transaction(function () use ($period, $bands) {
            // Publishing takes the same lock, so no report is published while the bands change.
            $period = ExamPeriod::query()->lockForUpdate()->findOrFail($period->id);
            if ($this->locked($period)) {
                throw CodedValidationException::withCodes(['bands' => [
                    'grade_bands_locked', 'A report for this period has been published, so its grades cannot change.',
                ]]);
            }
            $period->grade_bands = $bands ?: null;
            $period->save();
            $this->audit->updated('exam_period', $period);
        });
    }

    /**
     * The grade for a mark, or null without bands or without a mark.
     *
     * @param  list<array{grade: string, min_percent: int|float, meaning: string|null}>|null  $bands  highest first
     */
    public function gradeFor(?array $bands, int|float|null $mark, int|float $maxMark): ?string
    {
        if (! $bands || $mark === null) {
            return null;
        }
        // Whole hundredths, so 79.99 of 100 is never rounded up into 80%.
        $hundredths = fn (int|float $value) => (int) round($value * 100);
        foreach ($bands as $band) {
            if ($hundredths($mark) * 10000 >= $hundredths($band['min_percent']) * $hundredths($maxMark)) {
                return $band['grade'];
            }
        }

        return null;
    }
}
