<?php

namespace App\Services;

use App\Http\Resources\SubjectResource;
use App\Models\LessonCover;
use App\Models\Section;
use App\Models\TimetableLesson;
use Carbon\CarbonImmutable;

/**
 * One class's lessons in one week, as families see them: who teaches, who
 * covers, or that a lesson is cancelled. Never that a teacher is away, why, or
 * that a lesson still waits for cover: until the school has decided, the plan
 * is shown as usual.
 */
class FamilyTimetable
{
    public function __construct(
        private readonly Timetable $timetable,
        private readonly SchoolCalendar $calendar,
        private readonly SchoolClock $clock,
    ) {}

    /**
     * The school days of the week of this date, weekly days off left out.
     *
     * @return list<array<string, mixed>>
     */
    public function week(Section $section, CarbonImmutable $date): array
    {
        $monday = $date->startOfWeek(CarbonImmutable::MONDAY);
        $year = $section->academicYear;
        $lessons = $this->timetable->lessons(fn ($q) => $q->with('period')->where('timetable_lessons.section_id', $section->id));
        $covers = LessonCover::query()
            ->with('teacher.user', 'subject')
            ->where('section_id', $section->id)
            ->whereDate('date', '>=', $monday->toDateString())
            ->whereDate('date', '<=', $monday->addDays(6)->toDateString())
            ->get()
            ->filter(fn (LessonCover $c) => $c->counts($this->clock->today()))
            ->keyBy(fn (LessonCover $c) => "{$c->date->toDateString()}-{$c->lesson_period_id}");

        return array_map(function (int $weekday) use ($monday, $year, $lessons, $covers) {
            $day = $monday->addDays($weekday - 1);
            $date = $day->toDateString();
            $off = $this->calendar->dayOff($day);
            $inYear = $date >= $year->starts_on->toDateString() && $date <= $year->ends_on->toDateString();

            return [
                'date' => $date,
                'day_off' => $off,
                'lessons' => $off || ! $inYear ? [] : $lessons->where('weekday', $weekday)
                    ->map(fn (TimetableLesson $l) => $this->lesson($l, $covers->get("{$date}-{$l->lesson_period_id}")))
                    ->values()->all(),
            ];
        }, $this->timetable->weekdays());
    }

    /** @return array<string, mixed> */
    private function lesson(TimetableLesson $lesson, ?LessonCover $cover): array
    {
        $assignment = $lesson->assignment;

        return [
            'period' => $lesson->period->only(['id', 'name', 'starts_at', 'ends_at']),
            'subject' => new SubjectResource($cover ? $cover->subject : $assignment->subject),
            // Null while the school has no teacher for this lesson.
            'teacher' => $assignment->is_active && $assignment->teacher->user->is_active ? $assignment->teacher->user->name : null,
            'cover_teacher' => $cover?->teacher?->user->name,
            'cancelled' => $cover !== null && $cover->teacher_id === null,
        ];
    }
}
