<?php

namespace App\Services;

use App\Enums\PortfolioStatus;
use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Models\PortfolioEntry;
use App\Models\Student;
use App\Models\TeacherAssignment;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Growth portfolio rules (planning report v1.1, sections 4 and 5).
 *
 * - A student's portfolio circle is their verified guardians (active links)
 *   and the teachers with an active assignment in the student's current
 *   section. Only people in the circle can write about the student, and the
 *   audience of an entry is chosen from it: never the whole school.
 * - A draft is private to its author. There is no administrator override:
 *   administrators have no portfolio access at all until an explicit
 *   oversight responsibility is designed.
 * - A shared entry can be read by the people its author chose, while they are
 *   still in the circle. A revoked guardian link or an ended teaching
 *   assignment ends access on the next request.
 * - Sharing needs the student's agreement, confirmed by the author.
 * - Changing an entry after it was shared is a revision with a reason;
 *   withdrawing hides it again. Both are recorded.
 * - Drafts are not copied into the audit log: the log records that a draft
 *   changed, not what it says, so it cannot become a way around privacy.
 */
class PortfolioService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Active students the user may write about: a guardian's verified
     * children, or the students in the sections a teacher teaches.
     *
     * @return Builder<Student>
     */
    public function studentsFor(User $user): Builder
    {
        $query = Student::query()->where('students.is_active', true);

        return match ($user->role) {
            UserRole::Guardian => $query->whereHas('guardians', fn ($q) => $q->where('guardians.user_id', $user->id)),
            UserRole::Teacher => $query->whereHas('latestEnrollment', fn ($q) => $q->whereIn(
                'enrollments.section_id',
                $this->teacherSections($user),
            )),
            default => $query->whereRaw('1 = 0'),
        };
    }

    /** Is the user in the student's portfolio circle right now? */
    public function inCircle(User $user, Student $student): bool
    {
        return $user->is_active && $this->studentsFor($user)->whereKey($student->getKey())->exists();
    }

    /**
     * The people who may be chosen as an entry's audience: the student's
     * verified guardians and current teachers, with active accounts.
     *
     * @return Collection<int, array{user: User, role: string, detail: string}>
     */
    public function circle(Student $student): Collection
    {
        $guardians = $student->guardians()->with('user')->get()
            ->filter(fn ($guardian) => $guardian->user?->is_active)
            ->map(fn ($guardian) => [
                'user' => $guardian->user,
                'role' => UserRole::Guardian->value,
                'detail' => (string) $guardian->pivot->relationship,
            ]);

        $sectionId = $student->latestEnrollment?->section_id;
        $teachers = $sectionId === null ? collect() : TeacherAssignment::query()
            ->where('section_id', $sectionId)
            ->where('is_active', true)
            ->with('teacher.user', 'subject')
            ->get()
            ->filter(fn (TeacherAssignment $a) => $a->teacher->user?->is_active)
            ->groupBy('teacher_id')
            ->map(fn (Collection $assignments) => [
                'user' => $assignments->first()->teacher->user,
                'role' => UserRole::Teacher->value,
                'detail' => $assignments->pluck('subject.name')->sort()->implode(', '),
            ]);

        return $guardians->concat($teachers->values())
            ->sortBy(fn (array $member) => [$member['role'] === 'guardian' ? 0 : 1, $member['user']->name])
            ->values();
    }

    /**
     * Entries the user may read in this student's portfolio: their own in any
     * state, and shared entries whose audience includes them. Newest first.
     *
     * @return Collection<int, PortfolioEntry>
     */
    public function visibleEntries(User $user, Student $student): Collection
    {
        return PortfolioEntry::query()
            ->where('student_id', $student->id)
            ->where(fn ($q) => $q->where('author_id', $user->id)
                ->orWhere(fn ($q) => $q->where('status', PortfolioStatus::Shared)
                    ->whereHas('audience', fn ($q) => $q->where('users.id', $user->id))))
            ->with('author', 'audience')
            ->orderByDesc('occurred_on')
            ->orderByDesc('id')
            ->get();
    }

    /** The author always; anyone else only while shared with them and in the circle. */
    public function canRead(User $user, PortfolioEntry $entry): bool
    {
        if (! $this->inCircle($user, $entry->student)) {
            return false;
        }

        return $entry->isAuthor($user)
            || ($entry->status === PortfolioStatus::Shared
                && $entry->audience()->whereKey($user->id)->exists());
    }

    /** @param array<string, mixed> $content */
    public function create(User $author, Student $student, array $content): PortfolioEntry
    {
        $entry = new PortfolioEntry($content);
        $entry->student_id = $student->id;
        $entry->author_id = $author->id;
        $entry->save();

        // What and when, not what it says: drafts stay private.
        $this->audit->record('portfolio_entry.created', $entry, null, [
            'student_id' => $student->id,
            'kind' => $entry->kind->value,
            'context' => $entry->context->value,
            'status' => $entry->status->value,
        ]);

        return $entry;
    }

    /**
     * A draft that was never shared changes freely. Once shared, a change is a
     * revision: it needs a reason, raises the revision number and is recorded
     * with what it replaced, so readers can see that it changed and why.
     *
     * @param  array<string, mixed>  $content
     */
    public function update(PortfolioEntry $entry, array $content, ?string $reason): PortfolioEntry
    {
        $entry->fill($content);
        if (! $entry->isDirty()) {
            return $entry;
        }

        if (! $entry->wasShared()) {
            $fields = array_keys($entry->getDirty());
            $entry->save();
            $this->audit->record('portfolio_entry.updated', $entry, null, ['fields' => $fields]);

            return $entry;
        }

        if (blank($reason)) {
            throw CodedValidationException::withCodes([
                'reason' => ['portfolio_revision_reason_required', 'Say why you are changing an entry you have shared. Its readers will see the reason.'],
            ]);
        }

        DB::transaction(function () use ($entry, $reason) {
            $entry->revision++;
            $entry->revised_at = now();
            $entry->revision_reason = $reason;
            $entry->save();
            $this->audit->updated('portfolio_entry', $entry, 'revised');
        });

        return $entry;
    }

    /**
     * Share with the chosen people, or change who sees a shared entry. Every
     * person must be in the student's circle now; the author is never listed.
     *
     * @param  list<string>  $audience  users' public ids
     */
    public function share(PortfolioEntry $entry, array $audience): PortfolioEntry
    {
        $circle = $this->circle($entry->student)
            ->filter(fn (array $member) => $member['user']->id !== $entry->author_id)
            ->keyBy(fn (array $member) => $member['user']->public_id);

        $unknown = array_values(array_diff($audience, $circle->keys()->all()));
        if ($unknown !== []) {
            throw CodedValidationException::withCodes([
                'audience' => ['portfolio_audience_not_allowed', 'Choose only from the student’s verified guardians and current teachers.'],
            ]);
        }

        $userIds = $circle->only($audience)->map(fn (array $member) => $member['user']->id)->values()->all();

        DB::transaction(function () use ($entry, $userIds) {
            $before = $entry->audience()->pluck('users.id')->sort()->values()->all();
            $wasStatus = $entry->status;

            $entry->audience()->sync($userIds);
            $entry->status = PortfolioStatus::Shared;
            $entry->student_agreed_at = now();
            $entry->first_shared_at ??= now();
            if ($wasStatus !== PortfolioStatus::Shared) {
                $entry->shared_at = now();
                $entry->withdrawn_at = null;
                $entry->withdrawal_reason = null;
            }
            $entry->save();

            $this->audit->record('portfolio_entry.shared', $entry,
                ['status' => $wasStatus->value, 'audience' => $before],
                ['status' => PortfolioStatus::Shared->value, 'audience' => collect($userIds)->sort()->values()->all()],
            );
        });

        return $entry;
    }

    /** Hide a shared entry from its audience again. The author keeps it. */
    public function withdraw(PortfolioEntry $entry, ?string $reason): PortfolioEntry
    {
        if ($entry->status !== PortfolioStatus::Shared) {
            abort(409, 'Only a shared entry can be withdrawn.');
        }

        $entry->status = PortfolioStatus::Withdrawn;
        $entry->withdrawn_at = now();
        $entry->withdrawal_reason = $reason;
        $entry->save();
        $this->audit->updated('portfolio_entry', $entry, 'withdrawn');

        return $entry;
    }

    /** Only a draft that was never shared can be deleted; anything else is withdrawn instead. */
    public function delete(PortfolioEntry $entry): void
    {
        if ($entry->wasShared()) {
            abort(409, 'This entry was shared, so it is kept. Withdraw it instead.');
        }

        $this->audit->record('portfolio_entry.deleted', $entry, ['student_id' => $entry->student_id], null);
        $entry->delete();
    }

    /** @return list<int> */
    private function teacherSections(User $user): array
    {
        return TeacherAssignment::query()
            ->where('is_active', true)
            ->whereHas('teacher', fn ($q) => $q->where('user_id', $user->id))
            ->pluck('section_id')
            ->unique()
            ->values()
            ->all();
    }
}
