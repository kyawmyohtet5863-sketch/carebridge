<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\Student;
use App\Models\TeacherAssignment;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * A student's circle (planning report v1.1, sections 4 and 5): the people
 * who work on the student's growth and support together.
 *
 * - Their verified guardians (active links), and
 * - the teachers with an active assignment in the student's current section.
 *
 * Membership is worked out on every request, so a revoked guardian link or an
 * ended assignment takes effect at once. Administrators are never members:
 * support oversight is read only (SupportOversight), and growth portfolio
 * oversight is not designed yet.
 */
class StudentCircle
{
    /**
     * Active students whose circle the user is in: a guardian's verified
     * children, or the students in the sections a teacher teaches.
     *
     * @return Builder<Student>
     */
    public function studentsFor(User $user): Builder
    {
        $query = Student::query()->where('students.is_active', true);

        return match ($user->role) {
            UserRole::Guardian => $query->whereHas('guardians', fn ($q) => $q->where('guardians.user_id', $user->id)),
            UserRole::Teacher => $query->whereHas('currentEnrollment', fn ($q) => $q->whereIn(
                'enrollments.section_id',
                $this->teacherSections($user),
            )),
            default => $query->whereRaw('1 = 0'),
        };
    }

    /** Is the user in the student's circle right now? */
    public function contains(User $user, Student $student): bool
    {
        return $user->is_active && $this->studentsFor($user)->whereKey($student->getKey())->exists();
    }

    /**
     * Everyone in the circle with an active account, guardians first.
     * `detail` is the relationship (e.g. "mother") or the subjects taught.
     *
     * @return Collection<int, array{user: User, role: string, detail: string}>
     */
    public function members(Student $student): Collection
    {
        $guardians = $student->guardians()->with('user')->get()
            ->filter(fn ($guardian) => $guardian->user?->is_active)
            ->map(fn ($guardian) => [
                'user' => $guardian->user,
                'role' => UserRole::Guardian->value,
                'detail' => (string) $guardian->pivot->relationship,
            ]);

        $sectionId = $student->currentEnrollment?->section_id;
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
     * Members as the API shows them, optionally leaving one user out.
     *
     * @return Collection<int, array{id: string, name: string, role: string, detail: string}>
     */
    public function present(Student $student, ?User $except = null): Collection
    {
        return $this->members($student)
            ->reject(fn (array $member) => $except !== null && $member['user']->id === $except->id)
            ->map(fn (array $member) => [
                'id' => $member['user']->public_id,
                'name' => $member['user']->name,
                'role' => $member['role'],
                'detail' => $member['detail'],
            ])->values();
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
