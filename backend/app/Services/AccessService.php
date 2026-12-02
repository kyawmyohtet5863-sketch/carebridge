<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Models\AccessGrant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Administrative permissions (planning report v1.1, section 4).
 *
 * - A Main Admin holds every capability for the whole school.
 * - A Sub-admin holds only active grants: a capability for one section, or for
 *   the whole school. Grants are read from the database on every request, so
 *   a revocation or expiry applies on the next request.
 * - Teachers and guardians hold no capabilities; their access comes from
 *   teacher assignments and verified guardian links instead.
 *
 * Grants are loaded once per request and cached on the request itself, so a
 * cache can never outlive the request (even in a long-running worker).
 */
class AccessService
{
    /**
     * May this user use the capability for this section? Pass no section for
     * school-wide actions, which need a school-wide grant.
     */
    public function can(User $user, Capability $capability, ?int $sectionId = null): bool
    {
        if (! $user->is_active) {
            return false;
        }
        if ($user->role === UserRole::MainAdmin) {
            return true;
        }
        if ($user->role !== UserRole::SubAdmin) {
            return false;
        }

        return $this->grantsFor($user)->contains(fn (AccessGrant $g) => $g->capability === $capability
            && ($g->section_id === null || ($sectionId !== null && $g->section_id === $sectionId)));
    }

    /** True when the user holds the capability for at least one section, or school-wide. */
    public function canAnywhere(User $user, Capability $capability): bool
    {
        return $this->sectionsFor($user, $capability) !== [];
    }

    /**
     * Section ids the user may use the capability for: null means every
     * section (school-wide), an empty array means none.
     *
     * @return list<int>|null
     */
    public function sectionsFor(User $user, Capability $capability): ?array
    {
        if ($this->can($user, $capability)) {
            return null;
        }
        if ($user->role !== UserRole::SubAdmin || ! $user->is_active) {
            return [];
        }

        return $this->grantsFor($user)
            ->filter(fn (AccessGrant $g) => $g->capability === $capability && $g->section_id !== null)
            ->pluck('section_id')
            ->unique()
            ->values()
            ->all();
    }

    /** Throws 403 unless the user may use the capability for this section (or school-wide). */
    public function authorize(User $user, Capability $capability, ?int $sectionId = null): void
    {
        if (! $this->can($user, $capability, $sectionId)) {
            abort(403, $sectionId === null
                ? 'You do not have permission to perform this action.'
                : 'You do not have permission to perform this action for this section.');
        }
    }

    /**
     * What the user may do, for clients to shape their menus. The server still
     * checks every request. Example: {"attendance.correct": [3], "reports.review": "school"}
     *
     * @return array<string, 'school'|list<int>>
     */
    public function summary(User $user): array
    {
        $summary = [];
        foreach (Capability::cases() as $capability) {
            $sections = $this->sectionsFor($user, $capability);
            if ($sections === null) {
                $summary[$capability->value] = 'school';
            } elseif ($sections !== []) {
                $summary[$capability->value] = $sections;
            }
        }

        return $summary;
    }

    /** @return Collection<int, AccessGrant> */
    private function grantsFor(User $user): Collection
    {
        // The current request, looked up each time: Laravel reuses controller
        // (and injected service) instances, so a request captured in a
        // constructor could be an earlier one.
        $attributes = app(Request::class)->attributes;
        $key = "access_grants.{$user->id}";
        if (! $attributes->has($key)) {
            $attributes->set($key, AccessGrant::query()->active()->where('user_id', $user->id)->get());
        }

        return $attributes->get($key);
    }
}
