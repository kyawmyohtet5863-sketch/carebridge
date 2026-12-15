<?php

namespace App\Services;

use App\Exceptions\CodedValidationException;
use App\Http\Resources\SectionResource;
use App\Http\Resources\SubjectResource;
use App\Models\LessonCover;
use App\Models\LessonPeriod;
use App\Models\SchoolClosure;
use App\Models\Section;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAbsence;
use App\Models\TeacherAssignment;
use App\Models\TimetableLesson;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Teacher absence and cover. Rules in one place:
 * - An absence is whole days, at most MAX_DAYS, and a teacher's absences do
 *   not overlap. A longer leave is a change of teacher: switch the assignment
 *   off and assign someone else.
 * - Its lessons come from the timetable: the teacher's lessons on the school
 *   days inside it.
 * - Cover is planned per lesson and date, for today or later, by a teacher who
 *   is at school that day and free at that time. Or the lesson is cancelled.
 * - Someone who covers and is then recorded absent no longer covers.
 * - Covering opens the class's attendance on that day only
 *   (AttendanceService::canRecord), and nothing else.
 */
class AbsenceCover
{
    public const MAX_DAYS = 31;

    /** Chosen instead of a teacher: the lesson does not take place. */
    public const CANCELLED = 'cancelled';

    public function __construct(
        private readonly Timetable $timetable,
        private readonly LessonCovers $covers,
        private readonly AuditLogger $audit,
        private readonly SchoolCalendar $calendar,
        private readonly SchoolClock $clock,
    ) {}

    public function recordAbsence(User $user, Teacher $teacher, CarbonImmutable $from, CarbonImmutable $to, ?string $note): TeacherAbsence
    {
        $this->assertLength($from, $to);

        return DB::transaction(function () use ($user, $teacher, $from, $to, $note) {
            // Two people recording at once wait here instead of both saving.
            Teacher::whereKey($teacher->id)->lockForUpdate()->first();
            $this->assertNoOverlap($teacher, $from, $to);
            $absence = TeacherAbsence::create([
                'teacher_id' => $teacher->id,
                'starts_on' => $from->toDateString(),
                'ends_on' => $to->toDateString(),
                'note' => $note,
                'recorded_by' => $user->id,
            ]);
            $this->audit->record('teacher_absence.created', $absence, null, $this->describe($absence));
            $this->dropCoversBy($teacher, $from, $to);

            return $absence;
        });
    }

    /** The teacher is back earlier or later than planned. */
    public function changeLastDay(TeacherAbsence $absence, CarbonImmutable $to): void
    {
        $this->assertLength($absence->starts_on, $to);

        DB::transaction(function () use ($absence, $to) {
            TeacherAbsence::whereKey($absence->id)->lockForUpdate()->firstOrFail();
            Teacher::whereKey($absence->teacher_id)->lockForUpdate()->first();
            $this->assertNoOverlap($absence->teacher, $absence->starts_on, $to, $absence);
            $before = $this->describe($absence);
            if ($before['ends_on'] === $to->toDateString()) {
                return;
            }
            $absence->update(['ends_on' => $to->toDateString()]);
            $this->audit->record('teacher_absence.updated', $absence, $before, $this->describe($absence));
            $this->covers->drop($absence->covers()->whereDate('date', '>', $to->toDateString())->get());
            $this->dropCoversBy($absence->teacher, $absence->starts_on, $to);
        });
    }

    public function removeAbsence(TeacherAbsence $absence): void
    {
        DB::transaction(function () use ($absence) {
            TeacherAbsence::whereKey($absence->id)->lockForUpdate()->firstOrFail();
            $this->covers->drop($absence->covers()->get());
            $absence->delete();
            $this->audit->record('teacher_absence.deleted', $absence, $this->describe($absence), null);
        });
    }

    /**
     * The absent teacher's lessons, in time order, each with its cover.
     *
     * @param  list<int>|null  $sections  only these sections; null for every section
     * @return Collection<int, array{date: CarbonImmutable, section: Section, subject: Subject, period: LessonPeriod, cover: ?LessonCover}>
     */
    public function lessons(TeacherAbsence $absence, ?array $sections = null): Collection
    {
        $weekly = $this->timetable->lessons(fn ($q) => $q
            ->with('period')
            ->whereHas('assignment', fn ($a) => $a->where('teacher_id', $absence->teacher_id)->where('is_active', true))
            ->when($sections !== null, fn ($s) => $s->whereIn('timetable_lessons.section_id', $sections)));
        $covers = $absence->covers()
            ->with('section.schoolClass', 'section.academicYear', 'subject', 'period', 'teacher.user')
            ->when($sections !== null, fn ($q) => $q->whereIn('section_id', $sections))
            ->get()
            ->keyBy(fn (LessonCover $c) => "{$c->date->toDateString()}-{$c->section_id}-{$c->lesson_period_id}");

        $rows = collect();
        foreach ($this->schoolDays($absence->starts_on, $absence->ends_on) as $date => $day) {
            foreach ($weekly->where('weekday', $day->dayOfWeekIso) as $lesson) {
                $year = $lesson->section->academicYear;
                if ($date < $year->starts_on->toDateString() || $date > $year->ends_on->toDateString()) {
                    continue;
                }
                $cover = $covers->pull("{$date}-{$lesson->section_id}-{$lesson->lesson_period_id}");
                // A planned cover whose account was switched off since is no cover.
                if ($cover && ! $cover->counts($this->clock->today())) {
                    $cover = null;
                }
                $rows->push([
                    'date' => $day,
                    'section' => $lesson->section,
                    // A cover keeps the subject it was made for.
                    'subject' => $cover->subject ?? $lesson->assignment->subject,
                    'period' => $lesson->period,
                    'cover' => $cover,
                ]);
            }
        }
        // What was covered, also when the timetable or calendar changed since.
        foreach ($covers->filter(fn (LessonCover $c) => $this->isPast($c->date)) as $cover) {
            $rows->push(['date' => $cover->date, 'section' => $cover->section, 'subject' => $cover->subject, 'period' => $cover->period, 'cover' => $cover]);
        }

        return $rows->sortBy(fn (array $r) => $r['date']->toDateString().$r['period']->starts_at)->values();
    }

    /**
     * The lessons for the page, each with the teachers who are free while
     * cover can still be planned.
     *
     * @param  list<int>|null  $sections
     * @return list<array<string, mixed>>
     */
    public function present(TeacherAbsence $absence, ?array $sections): array
    {
        $rows = $this->lessons($absence, $sections);
        $teachers = Teacher::query()
            ->with('user')
            ->whereHas('user', fn ($q) => $q->where('is_active', true))
            ->get()
            ->sortBy(fn (Teacher $t) => $t->user->name);
        $unavailable = $this->unavailable($absence->starts_on, $absence->ends_on);
        $assignments = TeacherAssignment::query()
            ->where('is_active', true)
            ->whereHas('section', fn ($q) => $q->whereIn('academic_year_id', $rows->map(fn (array $r) => $r['section']->academic_year_id)->unique()))
            ->get()
            ->groupBy('teacher_id');

        return $rows->map(function (array $row) use ($teachers, $unavailable, $assignments) {
            $open = ! $this->isPast($row['date']);
            $free = $open ? $teachers
                // The teacher who covers now stays in the list.
                ->filter(fn (Teacher $t) => $row['cover']?->teacher_id === $t->id || $unavailable($t->id, $row) === null)
                ->map(fn (Teacher $t) => $this->person($t) + ['knows' => $this->knows($assignments->get($t->id), $row)])
                // Those who know the class first, then those who teach the subject.
                ->sortBy(fn (array $t) => match ($t['knows']) {
                    'class' => 0, 'subject' => 1, default => 2
                })
                ->values()->all() : [];

            return [
                'date' => $row['date']->toDateString(),
                'lesson_period_id' => $row['period']->id,
                'section' => new SectionResource($row['section']),
                'subject' => new SubjectResource($row['subject']),
                'cover' => $row['cover']?->teacher ? $this->person($row['cover']->teacher) : null,
                'cancelled' => $this->choice($row['cover']) === self::CANCELLED,
                // False for past days: what happened stays as it was.
                'open' => $open,
                'free' => $free,
            ];
        })->all();
    }

    /**
     * Choose who takes a lesson on a date (an account's public id), CANCELLED,
     * or undecided (null). `$seen` is what the user saw there; when someone
     * else changed it in between, nothing is saved (409).
     */
    public function setCover(User $user, TeacherAbsence $absence, CarbonImmutable $date, int $sectionId, int $periodId, ?string $choice, ?string $seen): void
    {
        if ($this->isPast($date)) {
            throw CodedValidationException::withCodes(['date' => ['cover_past', 'Cover can only be planned for today or later.']]);
        }

        try {
            DB::transaction(function () use ($user, $absence, $date, $sectionId, $periodId, $choice, $seen) {
                // The absence, the section, then the teacher, always in this order.
                $absence = TeacherAbsence::whereKey($absence->id)->lockForUpdate()->first() ?? $this->changedMeanwhile();
                Section::whereKey($sectionId)->lockForUpdate()->first();
                $row = $this->lessons($absence, [$sectionId])->first(
                    fn (array $r) => $r['date']->toDateString() === $date->toDateString() && $r['period']->id === $periodId,
                );
                // No such lesson: the timetable or the absence changed after the page was opened.
                if (! $row || $this->choice($row['cover']) !== $seen) {
                    $this->changedMeanwhile();
                }
                if ($choice === $seen) {
                    return;
                }
                if ($choice === null) {
                    $this->covers->drop(collect([$row['cover']]));

                    return;
                }

                $teacher = $choice === self::CANCELLED ? null : $this->availableTeacher($choice, $row);
                $before = $row['cover']?->decision();
                $slot = ['section_id' => $sectionId, 'lesson_period_id' => $periodId];
                // Also finds a cover by an account that was switched off since.
                $cover = LessonCover::query()->where($slot)->whereDate('date', $date->toDateString())->first()
                    ?? new LessonCover($slot + ['date' => $date->toDateString()]);
                $cover->fill([
                    'teacher_absence_id' => $absence->id,
                    'subject_id' => $row['subject']->id,
                    'teacher_id' => $teacher?->id,
                    'assigned_by' => $user->id,
                ])->save();
                $this->covers->record($cover, $before, $cover->load('teacher.user')->decision());
            });
        } catch (UniqueConstraintViolationException) {
            $this->changedMeanwhile();
        }
    }

    /**
     * Lessons from today on that are neither covered nor cancelled yet, with the earliest date.
     *
     * @param  list<int>|null  $sections
     * @return array{lessons: int, first_on: ?string}
     */
    public function uncovered(?array $sections): array
    {
        $dates = TeacherAbsence::query()
            ->whereDate('ends_on', '>=', $this->clock->today()->toDateString())
            ->get()
            ->flatMap(fn (TeacherAbsence $a) => $this->lessons($a, $sections))
            ->filter(fn (array $r) => ! $r['cover'] && ! $this->isPast($r['date']))
            ->map(fn (array $r) => $r['date']->toDateString());

        return ['lessons' => $dates->count(), 'first_on' => $dates->min()];
    }

    /**
     * For one day's timetable: which of these lessons' teachers are away, and who covers.
     *
     * @param  Collection<int, TimetableLesson>  $lessons
     * @return array<int, array{absence_id: int, cover: array{id: string, name: string}|null, cancelled: bool}> lesson id => absence
     */
    public function onDay(CarbonImmutable $date, Collection $lessons): array
    {
        $absences = TeacherAbsence::query()
            ->whereDate('starts_on', '<=', $date->toDateString())
            ->whereDate('ends_on', '>=', $date->toDateString())
            ->get()
            ->keyBy('teacher_id');
        $covers = LessonCover::query()
            ->with('teacher.user')
            ->whereDate('date', $date->toDateString())
            ->get()
            ->filter(fn (LessonCover $c) => $c->counts($this->clock->today()))
            ->keyBy(fn (LessonCover $c) => "{$c->section_id}-{$c->lesson_period_id}");

        $away = [];
        foreach ($lessons as $lesson) {
            $absence = $lesson->assignment->is_active ? $absences->get($lesson->assignment->teacher_id) : null;
            if ($absence) {
                $cover = $covers->get("{$lesson->section_id}-{$lesson->lesson_period_id}");
                $away[$lesson->id] = ['absence_id' => $absence->id, 'cover' => $cover?->teacher ? $this->person($cover->teacher) : null, 'cancelled' => $this->choice($cover) === self::CANCELLED];
            }
        }

        return $away;
    }

    /**
     * The teacher, if they are at school that day and free at that time.
     *
     * @param  array<string, mixed>  $row
     */
    private function availableTeacher(string $publicId, array $row): Teacher
    {
        $teacher = Teacher::query()
            ->whereHas('user', fn ($q) => $q->where('public_id', $publicId)->where('is_active', true))
            ->lockForUpdate()
            ->first();
        $problem = $teacher ? $this->unavailable($row['date'], $row['date'])($teacher->id, $row) : 'away';
        if ($problem === 'away') {
            throw CodedValidationException::withCodes(['teacher_id' => ['cover_teacher_not_allowed',
                'Choose a teacher who is at school on this day.']]);
        }
        if ($problem === 'busy') {
            throw CodedValidationException::withCodes(['teacher_id' => ['cover_teacher_busy',
                "{$teacher->user->name} already has a lesson at this time."]]);
        }

        return $teacher;
    }

    /**
     * Looks up once who is away, teaching or covering between two dates.
     *
     * @return callable(int, array<string, mixed>): ?string 'away' or 'busy', or null when free for that lesson
     */
    private function unavailable(CarbonImmutable $from, CarbonImmutable $to): callable
    {
        $away = TeacherAbsence::query()
            ->whereDate('starts_on', '<=', $to->toDateString())
            ->whereDate('ends_on', '>=', $from->toDateString())
            ->get()
            ->groupBy('teacher_id');
        $teaching = TimetableLesson::query()
            ->with('section', 'assignment')
            ->whereHas('assignment', fn ($q) => $q->where('is_active', true))
            ->get()
            ->keyBy(fn (TimetableLesson $l) => "{$l->assignment->teacher_id}-{$l->section->academic_year_id}-{$l->weekday}-{$l->lesson_period_id}");
        $covering = LessonCover::query()
            ->whereDate('date', '>=', $from->toDateString())
            ->whereDate('date', '<=', $to->toDateString())
            ->get()
            ->keyBy(fn (LessonCover $c) => "{$c->teacher_id}-{$c->date->toDateString()}-{$c->lesson_period_id}");

        return function (int $teacherId, array $row) use ($away, $teaching, $covering): ?string {
            $date = $row['date']->toDateString();
            $isAway = $away->get($teacherId)?->contains(
                fn (TeacherAbsence $a) => $a->starts_on->toDateString() <= $date && $a->ends_on->toDateString() >= $date,
            );
            if ($isAway) {
                return 'away';
            }
            $busy = $teaching->has("{$teacherId}-{$row['section']->academic_year_id}-{$row['date']->dayOfWeekIso}-{$row['period']->id}")
                || $covering->has("{$teacherId}-{$date}-{$row['period']->id}");

            return $busy ? 'busy' : null;
        };
    }

    /**
     * @param  Collection<int, TeacherAssignment>|null  $assignments
     * @param  array<string, mixed>  $row
     */
    private function knows(?Collection $assignments, array $row): ?string
    {
        return match (true) {
            (bool) $assignments?->contains('section_id', $row['section']->id) => 'class',
            (bool) $assignments?->contains('subject_id', $row['subject']->id) => 'subject',
            default => null,
        };
    }

    /** What was decided, as clients send it: a public id, CANCELLED, or null for nothing yet. */
    private function choice(?LessonCover $cover): ?string
    {
        return $cover ? ($cover->teacher ? $cover->teacher->user->public_id : self::CANCELLED) : null;
    }

    /** @return array{id: string, name: string} */
    private function person(Teacher $teacher): array
    {
        return ['id' => $teacher->user->public_id, 'name' => $teacher->user->name];
    }

    /** @return array<string, CarbonImmutable> Y-m-d => day, school days only */
    private function schoolDays(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $off = $this->calendar->weeklyDaysOff();
        $closures = $this->calendar->closuresBetween($from, $to);
        $days = [];
        for ($day = $from; $day->toDateString() <= $to->toDateString(); $day = $day->addDay()) {
            $date = $day->toDateString();
            $closed = $closures->contains(
                fn (SchoolClosure $c) => $c->starts_on->toDateString() <= $date && $c->ends_on->toDateString() >= $date,
            );
            if (! $closed && ! in_array($day->dayOfWeekIso, $off, true)) {
                $days[$date] = $day;
            }
        }

        return $days;
    }

    /** Someone who is away cannot cover. Past covers stay as they were. */
    private function dropCoversBy(Teacher $teacher, CarbonImmutable $from, CarbonImmutable $to): void
    {
        $this->covers->drop(LessonCover::query()
            ->where('teacher_id', $teacher->id)
            ->whereDate('date', '>=', max($from->toDateString(), $this->clock->today()->toDateString()))
            ->whereDate('date', '<=', $to->toDateString())
            ->get());
    }

    private function assertLength(CarbonImmutable $from, CarbonImmutable $to): void
    {
        if ($to->toDateString() < $from->toDateString()) {
            throw CodedValidationException::withCodes(['ends_on' => ['absence_end', 'The last day must not be before the first day.']]);
        }
        if ($to->toDateString() > $from->addDays(self::MAX_DAYS - 1)->toDateString()) {
            throw CodedValidationException::withCodes(['ends_on' => ['absence_too_long',
                'An absence can be at most '.self::MAX_DAYS.' days. For a longer leave, assign another teacher instead.']]);
        }
    }

    private function assertNoOverlap(Teacher $teacher, CarbonImmutable $from, CarbonImmutable $to, ?TeacherAbsence $except = null): void
    {
        $other = TeacherAbsence::query()
            ->where('teacher_id', $teacher->id)
            ->when($except, fn ($q) => $q->whereKeyNot($except->id))
            ->whereDate('starts_on', '<=', $to->toDateString())
            ->whereDate('ends_on', '>=', $from->toDateString())
            ->first();
        if ($other) {
            throw CodedValidationException::withCodes([$except ? 'ends_on' : 'starts_on' => ['absence_overlap',
                "{$teacher->user->name} is already recorded as away from {$other->starts_on->toDateString()} to {$other->ends_on->toDateString()}."]]);
        }
    }

    /**
     * For the audit log: never the note, which fewer people may read.
     *
     * @return array{teacher: string, starts_on: string, ends_on: string}
     */
    private function describe(TeacherAbsence $absence): array
    {
        return [
            'teacher' => $absence->teacher->user->name,
            'starts_on' => $absence->starts_on->toDateString(),
            'ends_on' => $absence->ends_on->toDateString(),
        ];
    }

    private function isPast(CarbonImmutable $date): bool
    {
        return $date->toDateString() < $this->clock->today()->toDateString();
    }

    private function changedMeanwhile(): never
    {
        abort(409, 'This lesson or its cover changed after you opened the page. Check it, then try again.');
    }
}
