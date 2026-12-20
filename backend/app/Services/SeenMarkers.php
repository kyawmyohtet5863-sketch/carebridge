<?php

namespace App\Services;

use App\Enums\PortfolioStatus;
use App\Models\PortfolioEntry;
use App\Models\SeenMarker;
use App\Models\Student;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * What a person has already seen, for "new" badges. A list response carries
 * `seen_as_of` (the server's time when it was built); the page sends it back
 * once shown, so anything that arrived in between stays new. The marker
 * never moves backwards, and never past now.
 */
class SeenMarkers
{
    public const REQUESTS = 'requests';

    public static function portfolio(string $studentPublicId): string
    {
        return "portfolio:{$studentPublicId}";
    }

    public function lastSeen(User $user, string $key): ?CarbonInterface
    {
        return SeenMarker::where('user_id', $user->id)->where('key', $key)->first()?->seen_at;
    }

    /** @param list<string> $keys @return array<string, CarbonInterface> */
    public function lastSeenMany(User $user, array $keys): array
    {
        return SeenMarker::where('user_id', $user->id)->whereIn('key', $keys)->get()
            ->mapWithKeys(fn (SeenMarker $m) => [$m->key => $m->seen_at])
            ->all();
    }

    public function markSeen(User $user, string $key, CarbonInterface $asOf): void
    {
        $at = CarbonImmutable::instance($asOf)->min(CarbonImmutable::now());
        $marker = SeenMarker::firstOrNew(['user_id' => $user->id, 'key' => $key]);
        if ($marker->exists && $marker->seen_at->gte($at)) {
            return;
        }
        $marker->seen_at = $at;
        $marker->save();
    }

    /**
     * Per student: growth entries shared with this reader (and still shared)
     * since they last opened that student's portfolio, counting a change
     * after sharing as new again. One query for all the students.
     *
     * @param  Collection<int, Student>  $students
     * @return array<int, int> student id => count
     */
    public function newEntries(User $user, Collection $students): array
    {
        $seen = $this->lastSeenMany($user, $students->map(fn (Student $s) => self::portfolio($s->public_id))->all());
        $entries = PortfolioEntry::query()
            ->whereIn('student_id', $students->pluck('id'))
            ->where('status', PortfolioStatus::Shared)
            ->whereHas('audience', fn ($q) => $q->where('users.id', $user->id))
            ->get(['student_id', 'shared_at', 'revised_at'])
            ->groupBy('student_id');

        return $students->mapWithKeys(fn (Student $s) => [$s->id => ($entries->get($s->id) ?? collect())
            ->filter(fn (PortfolioEntry $e) => self::isNew($e->revised_at?->max($e->shared_at) ?? $e->shared_at, $seen[self::portfolio($s->public_id)] ?? null))
            ->count(),
        ])->all();
    }

    /** True when something happened after the last look (or there was none). */
    public static function isNew(?CarbonInterface $happenedAt, ?CarbonInterface $lastSeen): bool
    {
        return $happenedAt !== null && ($lastSeen === null || $happenedAt->gt($lastSeen));
    }
}
