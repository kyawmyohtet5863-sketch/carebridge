<?php

namespace App\Services;

use App\Enums\SupportGoalStatus;
use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Models\SupportGoalEvent;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Practical support goals (planning report v1.1, section 5, "Support goals"),
 * shared with the student's circle (StudentCircle).
 *
 * - Teachers in the circle propose a goal: the student's preference, one
 *   realistic action, a responsible adult from the circle and a follow-up date.
 * - A verified guardian agrees. A teacher may record an agreement made in
 *   person, saying how it was given. Anyone in the circle may add context or
 *   disagree respectfully as a comment: acknowledgement is not agreement.
 * - Teachers start an agreed goal, review it with evidence of progress, and
 *   then complete it with a reflection or continue it with a new follow-up
 *   date. Revising a goal needs a reason and asks for agreement again.
 *   Closing needs a reason and is never presented as failure: a child's
 *   interests can change.
 * - Every step is an event on the goal's timeline and in the audit log.
 * - Administrators are not in the circle. Those with `support.manage` read
 *   goals through SupportOversight, without taking part.
 */
class SupportService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly StudentCircle $circle,
    ) {}

    /** @return Collection<int, SupportGoal> open goals first, then newest */
    public function goals(Student $student): Collection
    {
        return SupportGoal::query()
            ->where('student_id', $student->id)
            ->with('proposer', 'responsible', 'events.user')
            ->orderByRaw("case when status in ('completed', 'closed') then 1 else 0 end")
            ->orderByDesc('id')
            ->get();
    }

    /**
     * What the user may do with the goal now, for clients to show the right
     * buttons. Every action checks again.
     *
     * @return array<string, bool>
     */
    public function abilities(User $user, SupportGoal $goal): array
    {
        $teacher = $user->role === UserRole::Teacher;
        $status = $goal->status;

        return [
            'agree' => in_array($status, [SupportGoalStatus::Proposed, SupportGoalStatus::Agreed], true)
                && ! $this->hasAgreed($user, $goal),
            'comment' => $status->isOpen(),
            'start' => $teacher && $status === SupportGoalStatus::Agreed,
            'review' => $teacher && $status === SupportGoalStatus::Active,
            'continue' => $teacher && $status === SupportGoalStatus::Reviewed,
            'complete' => $teacher && $status === SupportGoalStatus::Reviewed,
            'revise' => $teacher && $status->isOpen(),
            'close' => $teacher && $status->isOpen(),
        ];
    }

    /** @param array<string, mixed> $plan title, student_preference, action, follow_up_on, responsible (user public id) */
    public function propose(User $teacher, Student $student, array $plan): SupportGoal
    {
        $this->assertTeacher($teacher);

        return DB::transaction(function () use ($teacher, $student, $plan) {
            $goal = new SupportGoal($plan);
            $goal->student_id = $student->id;
            $goal->proposed_by = $teacher->id;
            $goal->responsible_user_id = $this->responsibleId($student, $plan['responsible']);
            $goal->save();

            $this->event($goal, $teacher, 'proposed');
            $this->audit->created('support_goal', $goal);

            return $goal;
        });
    }

    /**
     * A guardian agrees (a note is optional). A teacher records an agreement
     * the family gave in person and must say how it was given. `$revision` is
     * the version they read: nobody agrees to a revision they have not seen.
     */
    public function agree(User $user, SupportGoal $goal, int $revision, ?string $note): SupportGoal
    {
        if ($user->role === UserRole::Teacher && blank($note)) {
            throw CodedValidationException::withCodes([
                'note' => ['support_agreement_note_required', 'Say how and when the family agreed, for example “Agreed with her mother at the meeting on 3 December.”'],
            ]);
        }

        return $this->step($goal, $user, [SupportGoalStatus::Proposed, SupportGoalStatus::Agreed], SupportGoalStatus::Agreed, 'agreed', $note,
            guard: function (SupportGoal $locked) use ($user, $revision) {
                if ($locked->revision !== $revision) {
                    abort(409, 'This goal was revised since you opened it. Reload and read the new version before agreeing.');
                }
                if ($this->hasAgreed($user, $locked)) {
                    abort(409, 'You have already agreed to this version of the goal.');
                }
            });
    }

    /** Context, a question or a respectful disagreement, from anyone in the circle. */
    public function comment(User $user, SupportGoal $goal, string $body): SupportGoal
    {
        return $this->step($goal, $user, $this->openStatuses(), null, 'commented', $body);
    }

    public function start(User $teacher, SupportGoal $goal): SupportGoal
    {
        $this->assertTeacher($teacher);

        return $this->step($goal, $teacher, [SupportGoalStatus::Agreed], SupportGoalStatus::Active, 'started', null);
    }

    /** Evidence of progress, recorded at the follow-up. */
    public function review(User $teacher, SupportGoal $goal, string $evidence): SupportGoal
    {
        $this->assertTeacher($teacher);

        return $this->step($goal, $teacher, [SupportGoalStatus::Active], SupportGoalStatus::Reviewed, 'reviewed', $evidence);
    }

    /** Keep going after a review, until a new follow-up date. */
    public function continue(User $teacher, SupportGoal $goal, string $followUpOn, ?string $note): SupportGoal
    {
        $this->assertTeacher($teacher);

        return $this->step($goal, $teacher, [SupportGoalStatus::Reviewed], SupportGoalStatus::Active, 'continued', $note,
            details: fn (SupportGoal $g) => ['follow_up_on' => ['from' => $g->follow_up_on->toDateString(), 'to' => $followUpOn]],
            change: fn (SupportGoal $g) => $g->follow_up_on = $followUpOn);
    }

    /** Completion records a reflection, not just a checkbox. */
    public function complete(User $teacher, SupportGoal $goal, string $reflection): SupportGoal
    {
        $this->assertTeacher($teacher);

        return $this->step($goal, $teacher, [SupportGoalStatus::Reviewed], SupportGoalStatus::Completed, 'completed', $reflection);
    }

    /** For example, the child's interest changed. Not a failure. */
    public function close(User $teacher, SupportGoal $goal, string $reason): SupportGoal
    {
        $this->assertTeacher($teacher);

        return $this->step($goal, $teacher, $this->openStatuses(), SupportGoalStatus::Closed, 'closed', $reason);
    }

    /**
     * Change the plan. The goal goes back to proposed, so the family agrees to
     * the new version; the event keeps what it replaced.
     *
     * @param  array<string, mixed>  $plan  any of title, student_preference, action, follow_up_on, responsible
     */
    public function revise(User $teacher, SupportGoal $goal, array $plan, string $reason): SupportGoal
    {
        $this->assertTeacher($teacher);
        if (array_key_exists('responsible', $plan)) {
            $plan['responsible_user_id'] = $this->responsibleId($goal->student, $plan['responsible']);
            unset($plan['responsible']);
        }

        return $this->step($goal, $teacher, $this->openStatuses(), SupportGoalStatus::Proposed, 'revised', $reason,
            change: function (SupportGoal $g) use ($plan) {
                $g->fill($plan);
                if (array_key_exists('responsible_user_id', $plan)) {
                    $g->responsible_user_id = $plan['responsible_user_id'];
                }
                if (! $g->isDirty(SupportGoal::PLAN)) {
                    throw CodedValidationException::withCodes([
                        'plan' => ['support_revision_unchanged', 'Change at least one part of the goal, or close it instead.'],
                    ]);
                }
                $g->revision++;
            },
            details: fn (SupportGoal $g) => ['before' => [
                'title' => $g->title,
                'student_preference' => $g->student_preference,
                'action' => $g->action,
                'follow_up_on' => $g->follow_up_on->toDateString(),
                'responsible' => $g->responsible?->name,
            ]]);
    }

    /**
     * One step: lock the goal, check its status, change it and add the event.
     * Two people acting at once cannot both move the goal on.
     *
     * @param  list<SupportGoalStatus>  $from
     * @param  (callable(SupportGoal): array<string, mixed>)|null  $details  worked out before the change
     */
    private function step(
        SupportGoal $goal,
        User $user,
        array $from,
        ?SupportGoalStatus $to,
        string $type,
        ?string $body,
        ?callable $details = null,
        ?callable $change = null,
        ?callable $guard = null,
    ): SupportGoal {
        DB::transaction(function () use ($goal, $user, $from, $to, $type, $body, $details, $change, $guard) {
            $locked = SupportGoal::query()->lockForUpdate()->with('responsible')->findOrFail($goal->id);
            if (! in_array($locked->status, $from, true)) {
                abort(409, 'This goal has moved on since you opened it. Reload to see its current state.');
            }
            if ($guard) {
                $guard($locked);
            }

            $before = $locked->status;
            $recorded = $details ? $details($locked) : null;
            if ($change) {
                $change($locked);
            }
            if ($to) {
                $locked->status = $to;
            }
            $locked->save();

            $this->event($locked, $user, $type, $body, $recorded);
            $this->audit->record("support_goal.{$type}", $locked, ['status' => $before->value], ['status' => $locked->status->value]);
        });

        return $goal->refresh();
    }

    /** @param array<string, mixed>|null $details */
    private function event(SupportGoal $goal, User $user, string $type, ?string $body = null, ?array $details = null): void
    {
        SupportGoalEvent::create([
            'support_goal_id' => $goal->id,
            'user_id' => $user->id,
            'type' => $type,
            'body' => $body,
            'details' => $details,
            'revision' => $goal->revision,
        ]);
    }

    /** Has the user agreed to the current version of the goal? */
    private function hasAgreed(User $user, SupportGoal $goal): bool
    {
        return $goal->events()
            ->where('type', 'agreed')
            ->where('user_id', $user->id)
            ->where('revision', $goal->revision)
            ->exists();
    }

    /** The responsible adult must be in the student's circle now. */
    private function responsibleId(Student $student, string $publicId): int
    {
        $member = $this->circle->members($student)->first(fn (array $m) => $m['user']->public_id === $publicId);
        if (! $member) {
            throw CodedValidationException::withCodes([
                'responsible' => ['support_responsible_not_allowed', 'Choose the responsible adult from the student’s verified guardians and current teachers.'],
            ]);
        }

        return $member['user']->id;
    }

    private function assertTeacher(User $user): void
    {
        if ($user->role !== UserRole::Teacher) {
            abort(403, 'Only the student’s teachers can do this. You can agree or add a comment.');
        }
    }

    /** @return list<SupportGoalStatus> */
    private function openStatuses(): array
    {
        return array_values(array_filter(SupportGoalStatus::cases(), fn (SupportGoalStatus $s) => $s->isOpen()));
    }
}
