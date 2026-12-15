<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Http\Resources\TeacherAssignmentResource;
use App\Models\AcademicYear;
use App\Models\LessonPeriod;
use App\Models\Section;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\User;
use App\Services\AbsenceCover;
use App\Services\AccessService;
use App\Services\SchoolCalendar;
use App\Services\SchoolClock;
use App\Services\Timetable;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The weekly timetable for administrators with `assignments.manage`, within
 * their sections: by class (to plan it), by teacher and by day (to see who
 * teaches when). Teachers read their own with GET /my/timetable.
 */
class TimetableController extends Controller
{
    public function __construct(
        private readonly Timetable $timetable,
        private readonly AccessService $access,
        private readonly SchoolCalendar $calendar,
        private readonly SchoolClock $clock,
        private readonly AbsenceCover $cover,
    ) {}

    /** GET /timetable/sections/{section} */
    public function section(Request $request, Section $section): JsonResponse
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage, $section->id);

        return $this->presentSection($section);
    }

    /** PUT /timetable/sections/{section}/slot { weekday, lesson_period_id, assignment_id, seen_assignment_id } */
    public function updateSlot(Request $request, Section $section): JsonResponse
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage, $section->id);
        $data = $request->validate([
            'weekday' => ['required', 'integer', 'between:1,7'],
            'lesson_period_id' => ['required', 'integer', 'exists:lesson_periods,id'],
            // Null empties the slot.
            'assignment_id' => ['present', 'nullable', 'integer'],
            // What the user saw in this slot, so a change by someone else is never overwritten unseen.
            'seen_assignment_id' => ['present', 'nullable', 'integer'],
        ]);

        $this->timetable->setSlot(
            $request->user(),
            $section->loadMissing('academicYear'),
            (int) $data['weekday'],
            LessonPeriod::findOrFail($data['lesson_period_id']),
            $data['assignment_id'] === null ? null : (int) $data['assignment_id'],
            $data['seen_assignment_id'] === null ? null : (int) $data['seen_assignment_id'],
        );

        return $this->presentSection($section);
    }

    /** GET /timetable/teachers/{teacher}: their week in the year in effect. */
    public function teacher(Request $request, Teacher $teacher): JsonResponse
    {
        $allowed = $this->allowed($request->user());
        $yearId = AcademicYear::inEffect()?->id;

        return response()->json(['data' => [
            'teacher' => ['id' => $teacher->user->public_id, 'name' => $teacher->user->name],
            // True when lessons in other sections may be left out.
            'limited' => $allowed !== null,
            'weekdays' => $this->timetable->weekdays(),
            'periods' => $this->timetable->periods(),
            'lessons' => $this->timetable->present($this->timetable->lessons(fn ($q) => $q
                ->whereHas('assignment', fn ($a) => $a->where('teacher_id', $teacher->id))
                ->where('sections.academic_year_id', $yearId)
                ->when($allowed !== null, fn ($s) => $s->whereIn('timetable_lessons.section_id', $allowed)))),
        ]]);
    }

    /**
     * GET /timetable/day?date= (default: today at school): everyone's lessons on that date.
     * A lesson whose teacher is away carries `away` { absence_id, cover, cancelled }.
     */
    public function day(Request $request): JsonResponse
    {
        $allowed = $this->allowed($request->user());
        $request->validate(['date' => ['sometimes', 'date_format:Y-m-d']]);
        $date = $request->filled('date')
            ? CarbonImmutable::createFromFormat('!Y-m-d', $request->string('date')->value())
            : $this->clock->today();
        $off = $this->calendar->dayOff($date);
        $lessons = $off ? collect() : $this->timetable->lessons(fn ($q) => $q
            ->where('weekday', $date->dayOfWeekIso)
            // Classes of the school year this date is in.
            ->whereHas('section.academicYear', fn ($y) => $y
                ->whereDate('starts_on', '<=', $date->toDateString())
                ->whereDate('ends_on', '>=', $date->toDateString()))
            ->when($allowed !== null, fn ($s) => $s->whereIn('timetable_lessons.section_id', $allowed)));
        $away = $this->cover->onDay($date, $lessons);

        return response()->json(['data' => [
            'date' => $date->toDateString(),
            'day_off' => $off,
            'limited' => $allowed !== null,
            'periods' => $this->timetable->periods(),
            'lessons' => array_map(fn (array $l) => $l + ['away' => $away[$l['id']] ?? null], $this->timetable->present($lessons)),
        ]]);
    }

    private function presentSection(Section $section): JsonResponse
    {
        $section->loadMissing(['schoolClass', 'academicYear']);
        $assignments = TeacherAssignmentController::ordered(TeacherAssignment::query())
            ->with(TeacherAssignmentController::RELATIONS)
            ->where('teacher_assignments.section_id', $section->id)
            ->where('teacher_assignments.is_active', true)
            ->whereHas('teacher.user', fn ($q) => $q->where('is_active', true))
            ->get();

        return response()->json(['data' => [
            'section' => new SectionResource($section),
            'editable' => ! $section->academicYear->isClosed(),
            'weekdays' => $this->timetable->weekdays(),
            'periods' => $this->timetable->periods(),
            'lessons' => $this->timetable->present($this->timetable->lessons(
                fn ($q) => $q->where('timetable_lessons.section_id', $section->id),
            )),
            // Who can be planned here now.
            'assignments' => TeacherAssignmentResource::collection($assignments),
        ]]);
    }

    /** @return list<int>|null section ids, or null for the whole school; 403 when none */
    private function allowed(User $user): ?array
    {
        $allowed = $this->access->sectionsFor($user, Capability::AssignmentsManage);
        if ($allowed === []) {
            abort(403, 'You do not have permission to see the timetable.');
        }

        return $allowed;
    }
}
