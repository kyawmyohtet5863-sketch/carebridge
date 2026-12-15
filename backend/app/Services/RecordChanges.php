<?php

namespace App\Services;

use App\Exceptions\CodedValidationException;
use App\Models\RecordChange;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * Safe corrections for attendance and marks (planning report v1.1, section 5):
 *
 * - Version: a short fingerprint of what is saved for one student. Clients
 *   send back the version they loaded; a different version means someone
 *   saved in between, and the save is refused for review (409), never
 *   silently overwritten.
 * - Reason: changing or removing a value saved on an earlier school day is a
 *   correction and needs a reason. Entering values, and fixing them on the
 *   same day, does not.
 * - History: every create, change and removal is kept with the old and new
 *   values, who did it, when, and the reason.
 */
class RecordChanges
{
    /**
     * @param  array<string, mixed>|null  $values  null when nothing is saved
     */
    public function version(?array $values): ?string
    {
        return $values === null ? null : substr(hash('sha256', json_encode($values)), 0, 16);
    }

    /** Whether a value last saved at `$savedAt` is from an earlier school day. */
    public function isFromEarlierDay(?CarbonInterface $savedAt): bool
    {
        if (! $savedAt) {
            return false;
        }

        $day = $savedAt->copy()->setTimezone(config('school.timezone'))->toDateString();

        return $day < CarbonImmutable::now(config('school.timezone'))->toDateString();
    }

    /** Refuses a correction of earlier-day values without a reason (422, `correction_reason_required`). */
    public function assertReason(bool $correctsEarlierDay, ?string $reason): void
    {
        if ($correctsEarlierDay && trim((string) $reason) === '') {
            throw CodedValidationException::withCodes([
                'reason' => ['correction_reason_required', 'Say why you are changing values saved on an earlier day.'],
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $key  student_id, section_id and the natural key columns
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>|null  $new
     */
    public function log(string $kind, array $key, ?array $old, ?array $new, User $user, ?string $reason): void
    {
        RecordChange::create($key + [
            'kind' => $kind,
            'old_values' => $old,
            'new_values' => $new,
            'reason' => trim((string) $reason) ?: null,
            'changed_by' => $user->id,
        ]);
    }

    /**
     * Newest first.
     *
     * @param  array<string, mixed>  $key
     * @return list<array<string, mixed>>
     */
    public function history(string $kind, array $key): array
    {
        return RecordChange::query()
            ->with('changer')
            ->where('kind', $kind)
            ->where($key)
            ->orderByDesc('id')
            ->get()
            ->map(fn (RecordChange $change) => $change->toApi())
            ->all();
    }

    /**
     * Student ids (of those given) that have any history for this key.
     *
     * @param  list<int>  $studentIds
     * @param  array<string, mixed>  $key
     * @return array<int, true>
     */
    public function studentsWithHistory(string $kind, array $studentIds, array $key): array
    {
        return RecordChange::query()
            ->where('kind', $kind)
            ->whereIn('student_id', $studentIds)
            ->where($key)
            ->distinct()
            ->pluck('student_id')
            ->mapWithKeys(fn ($id) => [(int) $id => true])
            ->all();
    }
}
