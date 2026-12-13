<?php

namespace App\Services;

use App\Models\SeenMarker;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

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

    /** True when something happened after the last look (or there was none). */
    public static function isNew(?CarbonInterface $happenedAt, ?CarbonInterface $lastSeen): bool
    {
        return $happenedAt !== null && ($lastSeen === null || $happenedAt->gt($lastSeen));
    }
}
