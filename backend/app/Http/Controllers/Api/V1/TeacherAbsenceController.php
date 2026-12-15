<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Http\Controllers\Controller;
use App\Models\Teacher;
use App\Models\TeacherAbsence;
use App\Models\User;
use App\Services\AbsenceCover;
use App\Services\AccessService;
use App\Services\SchoolClock;
use App\Services\Timetable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * Teacher absences and who covers their lessons (rules: AbsenceCover).
 *
 * Recording an absence needs `assignments.manage` for the whole school. A
 * Sub-admin with it for some sections sees the absences of teachers with
 * lessons there, without the note, and plans cover for those sections only.
 */
class TeacherAbsenceController extends Controller
{
    public function __construct(
        private readonly AbsenceCover $cover,
        private readonly AccessService $access,
        private readonly SchoolClock $clock,
        private readonly Timetable $timetable,
    ) {}

    /** GET /teacher-absences?when=current|past: now and coming (soonest first), or over (latest first). */
    public function index(Request $request): JsonResponse
    {
        $allowed = $this->allowed($request->user());
        $request->validate(['when' => ['sometimes', 'in:current,past']]);
        $past = $request->query('when') === 'past';

        $page = $this->visible($allowed)
            ->with('teacher.user')
            ->whereDate('ends_on', $past ? '<' : '>=', $this->clock->today()->toDateString())
            ->orderBy('starts_on', $past ? 'desc' : 'asc')
            ->orderBy('id')
            ->paginate(25);

        return response()->json([
            'data' => array_map(function (TeacherAbsence $absence) use ($allowed) {
                $lessons = $this->cover->lessons($absence, $allowed);

                return $this->summary($absence, $allowed) + [
                    'lessons' => $lessons->count(),
                    // Covered or cancelled: nothing left to decide.
                    'covered' => $lessons->whereNotNull('cover')->count(),
                ];
            }, $page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    /** POST /teacher-absences { teacher_id, starts_on, ends_on, note? } */
    public function store(Request $request): JsonResponse
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage);
        $data = $request->validate([
            'teacher_id' => ['required', 'uuid', Rule::exists('users', 'public_id')->where('role', 'teacher')->where('is_active', true)],
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'ends_on' => ['required', 'date_format:Y-m-d'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $absence = $this->cover->recordAbsence(
            $request->user(),
            Teacher::whereHas('user', fn ($q) => $q->where('public_id', $data['teacher_id']))->firstOrFail(),
            $this->date($data['starts_on']),
            $this->date($data['ends_on']),
            $data['note'] ?? null,
        );

        return $this->show($request, $absence)->setStatusCode(201);
    }

    /** GET /teacher-absences/{teacher_absence}: its lessons, who covers each, and who is free to. */
    public function show(Request $request, TeacherAbsence $teacherAbsence): JsonResponse
    {
        $allowed = $this->allowed($request->user());
        if ($allowed !== null && ! $this->visible($allowed)->whereKey($teacherAbsence->id)->exists()) {
            abort(404, 'Absence not found.');
        }

        return response()->json(['data' => $this->summary($teacherAbsence, $allowed) + [
            // Change the last day or remove the absence: school-wide administrators only.
            'editable' => $allowed === null,
            // True when lessons in other sections may be left out.
            'limited' => $allowed !== null,
            'periods' => $this->timetable->periods(),
            'lessons' => $this->cover->present($teacherAbsence, $allowed),
        ]]);
    }

    /** PATCH /teacher-absences/{teacher_absence} { ends_on } */
    public function update(Request $request, TeacherAbsence $teacherAbsence): JsonResponse
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage);
        $data = $request->validate(['ends_on' => ['required', 'date_format:Y-m-d']]);
        $this->cover->changeLastDay($teacherAbsence, $this->date($data['ends_on']));

        return $this->show($request, $teacherAbsence);
    }

    /** DELETE /teacher-absences/{teacher_absence}: recorded by mistake, or the teacher is here after all. */
    public function destroy(Request $request, TeacherAbsence $teacherAbsence): Response
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage);
        $this->cover->removeAbsence($teacherAbsence);

        return response()->noContent();
    }

    /** PUT /teacher-absences/{teacher_absence}/cover { date, section_id, lesson_period_id, teacher_id, cancelled?, seen_teacher_id, seen_cancelled? } */
    public function updateCover(Request $request, TeacherAbsence $teacherAbsence): JsonResponse
    {
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'section_id' => ['required', 'integer'],
            'lesson_period_id' => ['required', 'integer'],
            // Null: nobody covers; cancelled when `cancelled` is true, otherwise undecided.
            'teacher_id' => ['present', 'nullable', 'uuid', 'prohibited_if_accepted:cancelled'],
            'cancelled' => ['sometimes', 'boolean'],
            // What the user saw, so a change by someone else is never overwritten unseen.
            'seen_teacher_id' => ['present', 'nullable', 'uuid'],
            'seen_cancelled' => ['sometimes', 'boolean'],
        ]);
        $this->access->authorize($request->user(), Capability::AssignmentsManage, (int) $data['section_id']);

        $this->cover->setCover(
            $request->user(),
            $teacherAbsence,
            $this->date($data['date']),
            (int) $data['section_id'],
            (int) $data['lesson_period_id'],
            $request->boolean('cancelled') ? AbsenceCover::CANCELLED : $data['teacher_id'],
            $request->boolean('seen_cancelled') ? AbsenceCover::CANCELLED : $data['seen_teacher_id'],
        );

        return $this->show($request, $teacherAbsence);
    }

    /**
     * Absences of teachers with lessons (or covered lessons) in these sections.
     *
     * @param  list<int>|null  $allowed
     * @return Builder<TeacherAbsence>
     */
    private function visible(?array $allowed): Builder
    {
        return TeacherAbsence::query()->when($allowed !== null, fn ($q) => $q->where(fn ($q) => $q
            ->whereHas('teacher.assignments', fn ($a) => $a->where('is_active', true)
                ->whereIn('section_id', $allowed)
                ->whereExists(fn ($l) => $l->from('timetable_lessons')->whereColumn('timetable_lessons.teacher_assignment_id', 'teacher_assignments.id')))
            ->orWhereHas('covers', fn ($c) => $c->whereIn('section_id', $allowed))));
    }

    /**
     * @param  list<int>|null  $allowed
     * @return array<string, mixed>
     */
    private function summary(TeacherAbsence $absence, ?array $allowed): array
    {
        return [
            'id' => $absence->id,
            'teacher' => ['id' => $absence->teacher->user->public_id, 'name' => $absence->teacher->user->name],
            'starts_on' => $absence->starts_on->toDateString(),
            'ends_on' => $absence->ends_on->toDateString(),
            // For school-wide administrators only.
            'note' => $allowed === null ? $absence->note : null,
        ];
    }

    private function date(string $value): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('!Y-m-d', $value);
    }

    /** @return list<int>|null section ids, or null for the whole school; 403 when none */
    private function allowed(User $user): ?array
    {
        $allowed = $this->access->sectionsFor($user, Capability::AssignmentsManage);
        if ($allowed === []) {
            abort(403, 'You do not have permission to see teacher absences.');
        }

        return $allowed;
    }
}
