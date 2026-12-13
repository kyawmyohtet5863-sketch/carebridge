<?php

namespace App\Services;

use App\Enums\SupportGoalStatus;
use App\Models\SupportGoal;
use App\Models\SupportGoalEvent;
use App\Models\User;

/**
 * A support goal as the API shows it, with its timeline: to the student's
 * circle (with what the reader may do next), and read-only to administrators
 * overseeing support.
 */
class SupportGoalView
{
    /** Agreed and not finished: the circle is meant to follow it up by its date. */
    public const FOLLOWED_UP = [SupportGoalStatus::Agreed, SupportGoalStatus::Active, SupportGoalStatus::Reviewed];

    public function __construct(
        private readonly SupportService $support,
        private readonly SchoolClock $clock,
    ) {}

    /**
     * Pass no user for a read-only view: every `can` is false.
     *
     * @return array<string, mixed>
     */
    public function present(SupportGoal $goal, ?User $user): array
    {
        $goal->loadMissing('proposer', 'responsible', 'events.user');
        $person = fn (?User $u) => $u ? ['id' => $u->public_id, 'name' => $u->name, 'role' => $u->role->value] : null;
        $followUpOn = $goal->follow_up_on->toDateString();

        return [
            'id' => $goal->public_id,
            'title' => $goal->title,
            'student_preference' => $goal->student_preference,
            'action' => $goal->action,
            'responsible' => $person($goal->responsible),
            'follow_up_on' => $followUpOn,
            // An active goal past its follow-up date is waiting for a review.
            'follow_up_due' => $goal->status === SupportGoalStatus::Active && $followUpOn <= $this->clock->today()->toDateString(),
            'past_follow_up' => $this->isPastFollowUp($goal),
            'status' => $goal->status->value,
            'revision' => $goal->revision,
            'proposed_by' => $person($goal->proposer),
            'created_at' => $goal->created_at->toIso8601String(),
            'can' => $user
                ? $this->support->abilities($user, $goal)
                : array_fill_keys(['agree', 'comment', 'start', 'review', 'continue', 'complete', 'revise', 'close'], false),
            'events' => $goal->events->map(fn (SupportGoalEvent $e) => [
                'type' => $e->type,
                'by' => $person($e->user),
                'at' => $e->created_at->toIso8601String(),
                'body' => $e->body,
                'details' => $e->details,
                'revision' => $e->revision,
            ])->values(),
        ];
    }

    /** Agreed, not finished, and its follow-up date has passed: a review is overdue. */
    public function isPastFollowUp(SupportGoal $goal): bool
    {
        return in_array($goal->status, self::FOLLOWED_UP, true)
            && $goal->follow_up_on->toDateString() < $this->clock->today()->toDateString();
    }
}
