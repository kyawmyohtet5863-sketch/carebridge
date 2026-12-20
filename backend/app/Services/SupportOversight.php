<?php

namespace App\Services;

use App\Enums\Capability;
use App\Models\SupportGoal;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Support oversight (planning report v1.1, section 3, "Support oversight"):
 * administrators with `support.manage` read the support goals of students in
 * their sections, to coordinate and to notice follow-ups that have slipped.
 *
 * Read only. Goals are agreed and worked on by the student's circle (teachers
 * and verified guardians, see SupportService); an administrator does not
 * join the circle by reading them. Scope follows the student's current
 * section, as for family requests.
 */
class SupportOversight
{
    public function __construct(
        private readonly AccessService $access,
        private readonly SchoolClock $clock,
    ) {}

    /** Goals the user may oversee; 403 without `support.manage` anywhere. @return Builder<SupportGoal> */
    public function visibleTo(User $user): Builder
    {
        $sections = $this->access->sectionsFor($user, Capability::SupportManage);
        if ($sections === []) {
            abort(403, 'You do not have permission to see support goals.');
        }

        return SupportGoal::query()->when($sections !== null, fn ($q) => $q->whereHas(
            'student.currentEnrollment',
            fn ($e) => $e->whereIn('section_id', $sections),
        ));
    }

    /**
     * Agreed, not finished, and past the follow-up date: a review is overdue.
     *
     * @param  Builder<SupportGoal>  $query
     * @return Builder<SupportGoal>
     */
    public function pastFollowUp(Builder $query): Builder
    {
        return $query
            ->whereIn('status', array_column(SupportGoalView::FOLLOWED_UP, 'value'))
            ->where('follow_up_on', '<', $this->clock->today()->toDateString());
    }
}
