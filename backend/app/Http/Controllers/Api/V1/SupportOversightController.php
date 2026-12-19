<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Services\StudentCircle;
use App\Services\SupportGoalView;
use App\Services\SupportOversight;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Read-only support goals for administrators with `support.manage` for the
 * student's section (SupportOversight). A goal outside their sections is a 404.
 */
class SupportOversightController extends Controller
{
    private const RELATIONS = [
        'responsible', 'student.currentEnrollment.section.schoolClass', 'student.currentEnrollment.section.academicYear',
    ];

    public function __construct(
        private readonly SupportOversight $oversight,
        private readonly SupportGoalView $view,
        private readonly StudentCircle $circle,
    ) {}

    /**
     * GET /support-goals?show=past_follow_up (default) | open | finished &section_id=
     *
     * Past follow-up and open: the earliest follow-up date first. Finished:
     * the most recently finished first.
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'show' => ['sometimes', Rule::in(['past_follow_up', 'open', 'finished'])],
            'section_id' => ['sometimes', 'integer'],
        ]);
        $show = $data['show'] ?? 'past_follow_up';
        $query = $this->oversight->visibleTo($request->user())->with(self::RELATIONS);
        if (isset($data['section_id'])) {
            $query->whereHas('student.currentEnrollment', fn ($e) => $e->where('section_id', $data['section_id']));
        }
        match ($show) {
            'past_follow_up' => $this->oversight->pastFollowUp($query),
            'open' => $query->whereNotIn('status', ['completed', 'closed']),
            'finished' => $query->whereIn('status', ['completed', 'closed']),
        };
        $page = $show === 'finished'
            ? $query->orderByDesc('updated_at')->orderByDesc('id')->paginate(25)
            : $query->orderBy('follow_up_on')->orderBy('id')->paginate(25);

        return response()->json([
            'data' => $page->getCollection()->map(fn (SupportGoal $goal) => [
                'id' => $goal->public_id,
                'title' => $goal->title,
                'status' => $goal->status->value,
                'follow_up_on' => $goal->follow_up_on->toDateString(),
                'past_follow_up' => $this->view->isPastFollowUp($goal),
                'responsible' => $goal->responsible ? ['name' => $goal->responsible->name, 'role' => $goal->responsible->role->value] : null,
                'student' => $this->student($goal->student),
                'updated_at' => $goal->updated_at->toIso8601String(),
            ])->values(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    /** GET /support-goals/{goal}: the goal, its timeline and the student's circle. */
    public function show(Request $request, string $goal): JsonResponse
    {
        $found = $this->oversight->visibleTo($request->user())->with(self::RELATIONS)->where('public_id', $goal)->first();
        if (! $found) {
            abort(404, 'Goal not found.');
        }

        return response()->json([
            'data' => [
                'student' => $this->student($found->student),
                'circle' => $this->circle->present($found->student),
                'goal' => $this->view->present($found, null),
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function student(Student $student): array
    {
        $section = $student->currentEnrollment?->section;

        return [
            'id' => $student->public_id,
            'student_number' => $student->student_number,
            'name' => $student->name,
            'section' => $section ? new SectionResource($section) : null,
        ];
    }
}
