<?php

namespace App\Services;

use App\Enums\Capability;
use App\Exceptions\CodedValidationException;
use App\Http\Resources\SectionResource;
use App\Http\Resources\SubjectResource;
use App\Models\LessonPeriod;
use App\Models\Section;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\TimetableLesson;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The weekly timetable. Rules in one place:
 * - A slot (section, weekday, lesson period) holds one lesson: an active
 *   teacher assignment of that section.
 * - A teacher is in one place at a time within a school year.
 * - Lessons are planned on school days only. A weekday that becomes a day off
 *   keeps its lessons, unseen, in case it becomes a school day again.
 * - A closed year's timetable is not changed any more.
 * - When an assignment or its teacher's account is switched off, the lesson
 *   stays and needs a teacher, so nobody has to notice the gap by chance.
 * - Covers planned for a lesson that changes are taken away (LessonCovers).
 */
class Timetable
{
    private const RELATIONS = ['section.schoolClass', 'section.academicYear', 'assignment.subject', 'assignment.teacher.user'];

    public function __construct(
        private readonly AccessService $access,
        private readonly AuditLogger $audit,
        private readonly SchoolCalendar $calendar,
        private readonly LessonCovers $covers,
    ) {}

    /** @return list<array{id: int, name: string, starts_at: string, ends_at: string}> */
    public function periods(): array
    {
        return LessonPeriod::query()->orderBy('starts_at')->get()
            ->map(fn (LessonPeriod $p) => $p->only(['id', 'name', 'starts_at', 'ends_at']))
            ->all();
    }

    /** @return list<int> ISO weekdays with school */
    public function weekdays(): array
    {
        return array_values(array_diff(range(1, 7), $this->calendar->weeklyDaysOff()));
    }

    /**
     * Lessons in the order a timetable reads, narrowed by the caller.
     *
     * @param  callable(Builder<TimetableLesson>): mixed  $narrow
     * @return Collection<int, TimetableLesson>
     */
    public function lessons(callable $narrow): Collection
    {
        $query = TimetableLesson::query()
            ->with(self::RELATIONS)
            ->join('lesson_periods', 'lesson_periods.id', '=', 'timetable_lessons.lesson_period_id')
            ->join('sections', 'sections.id', '=', 'timetable_lessons.section_id')
            ->join('classes', 'classes.id', '=', 'sections.class_id')
            ->orderBy('weekday')
            ->orderBy('lesson_periods.starts_at')
            ->orderBy('classes.grade_level')
            ->orderBy('sections.name')
            ->select('timetable_lessons.*');
        $narrow($query);

        return $query->get();
    }

    /**
     * @param  Collection<int, TimetableLesson>  $lessons
     * @return list<array<string, mixed>>
     */
    public function present(Collection $lessons): array
    {
        return $lessons->map(fn (TimetableLesson $l) => [
            'id' => $l->id,
            'weekday' => $l->weekday,
            'lesson_period_id' => $l->lesson_period_id,
            'assignment_id' => $l->teacher_assignment_id,
            'section' => new SectionResource($l->section),
            'subject' => new SubjectResource($l->assignment->subject),
            'teacher' => [
                'id' => $l->assignment->teacher->user->public_id,
                'name' => $l->assignment->teacher->user->name,
            ],
            'needs_teacher' => ! $this->canTeach($l->assignment),
        ])->values()->all();
    }

    /**
     * Put an assignment in a slot, or empty the slot (null).
     *
     * `$seen` is the assignment the user saw there. If someone changed the
     * slot in between, nothing is saved (409).
     */
    public function setSlot(User $user, Section $section, int $weekday, LessonPeriod $period, ?int $assignmentId, ?int $seen): void
    {
        if ($section->academicYear->isClosed()) {
            throw CodedValidationException::withCodes(['section' => ['year_closed',
                "{$section->academicYear->name} is closed. Its timetable cannot be changed."]]);
        }
        if ($assignmentId !== null && ! in_array($weekday, $this->weekdays(), true)) {
            throw CodedValidationException::withCodes(['weekday' => ['not_a_school_day', 'There is no school on this day of the week.']]);
        }

        try {
            DB::transaction(function () use ($user, $section, $weekday, $period, $assignmentId, $seen) {
                // The section first, then the teacher: two people planning at
                // once wait for each other instead of double-booking.
                Section::whereKey($section->id)->lockForUpdate()->first();
                $lesson = TimetableLesson::query()
                    ->where(['section_id' => $section->id, 'weekday' => $weekday, 'lesson_period_id' => $period->id])
                    ->first();

                if ($lesson?->teacher_assignment_id !== $seen) {
                    $this->changedMeanwhile();
                }
                if ($assignmentId === $seen) {
                    return;
                }

                $assignment = $assignmentId === null ? null : $this->assignmentFor($section, $assignmentId);
                if ($assignment) {
                    Teacher::whereKey($assignment->teacher_id)->lockForUpdate()->first();
                    $this->assertFree($user, $assignment, $section, $weekday, $period);
                }

                $before = $this->describe($lesson?->assignment);
                if (! $assignment) {
                    $lesson->delete();
                } elseif ($lesson) {
                    $lesson->update(['teacher_assignment_id' => $assignment->id]);
                } else {
                    TimetableLesson::create([
                        'section_id' => $section->id,
                        'teacher_assignment_id' => $assignment->id,
                        'lesson_period_id' => $period->id,
                        'weekday' => $weekday,
                    ]);
                }

                $this->covers->dropForSlot($section, $weekday, $period->id, $assignment?->teacher_id);

                $slot = ['weekday' => $weekday, 'period' => $period->name];
                $this->audit->record('timetable.updated', $section,
                    $slot + ['lesson' => $before], $slot + ['lesson' => $this->describe($assignment)]);
            });
        } catch (UniqueConstraintViolationException) {
            $this->changedMeanwhile();
        }
    }

    /** The assignment, if it may be planned in this section now. */
    private function assignmentFor(Section $section, int $id): TeacherAssignment
    {
        $assignment = TeacherAssignment::with('teacher.user', 'subject')->where('section_id', $section->id)->find($id);
        if (! $assignment || ! $this->canTeach($assignment)) {
            throw CodedValidationException::withCodes(['assignment_id' => ['timetable_assignment_not_allowed',
                'Choose a teacher who is assigned to this class now.']]);
        }

        return $assignment;
    }

    /** A teacher cannot be in two classes at once. A lesson that needs a teacher still holds its slot. */
    private function assertFree(User $user, TeacherAssignment $assignment, Section $section, int $weekday, LessonPeriod $period): void
    {
        $other = TimetableLesson::query()
            ->with('section.schoolClass')
            ->where(['weekday' => $weekday, 'lesson_period_id' => $period->id])
            ->where('section_id', '!=', $section->id)
            ->whereHas('assignment', fn ($q) => $q->where('teacher_id', $assignment->teacher_id))
            ->whereHas('section', fn ($q) => $q->where('academic_year_id', $section->academic_year_id))
            ->first();
        if (! $other) {
            return;
        }

        // Name the other class only to someone who may see its timetable.
        $where = $this->access->can($user, Capability::AssignmentsManage, $other->section_id)
            ? "{$other->section->schoolClass->name} {$other->section->name}"
            : 'another class';
        throw CodedValidationException::withCodes(['assignment_id' => ['timetable_teacher_busy',
            "{$assignment->teacher->user->name} already teaches {$where} at this time."]]);
    }

    private function canTeach(TeacherAssignment $assignment): bool
    {
        return $assignment->is_active && $assignment->teacher->user->is_active;
    }

    private function describe(?TeacherAssignment $assignment): ?string
    {
        return $assignment ? "{$assignment->subject->name} · {$assignment->teacher->user->name}" : null;
    }

    private function changedMeanwhile(): never
    {
        abort(409, 'Someone else changed this lesson after you opened the timetable. Check it, then try again.');
    }
}
