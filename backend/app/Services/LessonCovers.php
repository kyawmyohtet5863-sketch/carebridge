<?php

namespace App\Services;

use App\Http\Resources\SectionResource;
use App\Http\Resources\SubjectResource;
use App\Models\LessonCover;
use App\Models\Section;
use App\Models\Teacher;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * The planned covers themselves: whose they are, and taking them away when
 * the plan they were made for changes. AbsenceCover plans them.
 */
class LessonCovers
{
    private const RELATIONS = ['section.schoolClass', 'section.academicYear', 'subject', 'period', 'teacher.user', 'absence.teacher.user'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly SchoolCalendar $calendar,
        private readonly SchoolClock $clock,
    ) {}

    /** Whether this teacher covers a lesson of this section today. */
    public function coversToday(Teacher $teacher, Section $section): bool
    {
        return LessonCover::query()
            ->where('teacher_id', $teacher->id)
            ->where('section_id', $section->id)
            ->whereDate('date', $this->clock->today()->toDateString())
            ->exists();
    }

    /**
     * What this teacher covers from one date to another (null: no end), in
     * time order, without days that became days off.
     *
     * @return list<array<string, mixed>>
     */
    public function of(Teacher $teacher, CarbonImmutable $from, ?CarbonImmutable $to = null): array
    {
        return LessonCover::query()
            ->with(self::RELATIONS)
            ->where('teacher_id', $teacher->id)
            ->whereDate('date', '>=', $from->toDateString())
            ->when($to, fn ($q) => $q->whereDate('date', '<=', $to->toDateString()))
            ->get()
            ->reject(fn (LessonCover $c) => $this->calendar->dayOff($c->date) !== null)
            ->sortBy(fn (LessonCover $c) => $c->date->toDateString().$c->period->starts_at)
            ->map(fn (LessonCover $c) => [
                'date' => $c->date->toDateString(),
                'period' => $c->period->only(['id', 'name', 'starts_at', 'ends_at']),
                'section' => new SectionResource($c->section),
                'subject' => new SubjectResource($c->subject),
                'for_teacher' => $c->absence->teacher->user->name,
            ])
            ->values()->all();
    }

    /**
     * A weekly lesson changed: covers planned for it, and covers its new
     * teacher had at that time, are taken away from today on. The absence
     * then shows those lessons as needing cover again.
     */
    public function dropForSlot(Section $section, int $weekday, int $periodId, ?int $newTeacherId): void
    {
        $year = $section->academicYear;
        $this->drop(LessonCover::query()
            ->where('lesson_period_id', $periodId)
            ->whereDate('date', '>=', $this->clock->today()->toDateString())
            ->whereDate('date', '>=', $year->starts_on->toDateString())
            ->whereDate('date', '<=', $year->ends_on->toDateString())
            ->where(fn ($q) => $q->where('section_id', $section->id)
                ->when($newTeacherId, fn ($q) => $q->orWhere('teacher_id', $newTeacherId)))
            ->get()
            ->filter(fn (LessonCover $c) => $c->date->dayOfWeekIso === $weekday));
    }

    /** @param Collection<int, LessonCover> $covers */
    public function drop(Collection $covers): void
    {
        foreach ($covers as $cover) {
            $cover->loadMissing(self::RELATIONS);
            $cover->delete();
            $this->record($cover, $cover->decision(), null);
        }
    }

    /** One audit entry per changed cover: the lesson, who covered it, and who covers it now (or "cancelled"). */
    public function record(LessonCover $cover, ?string $before, ?string $after): void
    {
        $lesson = [
            'date' => $cover->date->toDateString(),
            'period' => $cover->period->name,
            'class' => "{$cover->section->schoolClass->name} {$cover->section->name}",
            'subject' => $cover->subject->name,
            'absent_teacher' => $cover->absence->teacher->user->name,
        ];
        $this->audit->record('lesson_cover.updated', $cover->absence, $lesson + ['cover' => $before], $lesson + ['cover' => $after]);
    }
}
