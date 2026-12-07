<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Models\SupportGoalEvent;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\StudentCircle;
use App\Services\SupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Support goals for teachers and guardians in a student's circle (see
 * SupportService for the rules). The user always comes from the token. A
 * student or goal outside the user's circle is a 404, so nothing is revealed.
 */
class SupportGoalController extends Controller
{
    public function __construct(
        private readonly SupportService $support,
        private readonly StudentCircle $circle,
        private readonly AttendanceService $attendance, // the school's "today"
    ) {}

    /** GET /support/students/{student}: the student's goals and who can be responsible. */
    public function index(Request $request, string $student): JsonResponse
    {
        $user = $request->user();
        $child = $this->student($request, $student);

        return response()->json([
            'data' => [
                'student' => ['id' => $child->public_id, 'student_number' => $child->student_number, 'name' => $child->name],
                'circle' => $this->circle->present($child),
                'can_propose' => $user->role->value === 'teacher',
                'goals' => $this->support->goals($child)->map(fn (SupportGoal $goal) => $this->goal($goal, $user))->values(),
            ],
        ]);
    }

    /** POST /support/students/{student}/goals */
    public function store(Request $request, string $student): JsonResponse
    {
        $child = $this->student($request, $student);
        $plan = $request->validate($this->planRules(required: true));
        $goal = $this->support->propose($request->user(), $child, $plan);

        return response()->json(['data' => $this->goal($goal, $request->user())], 201);
    }

    /** POST /support/goals/{goal}/agree { revision, note? }: `revision` is the version the user read. */
    public function agree(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        return $this->respond($request, $this->support->agree($request->user(), $found, (int) $data['revision'], $data['note'] ?? null));
    }

    /** POST /support/goals/{goal}/comment { body } */
    public function comment(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate(['body' => ['required', 'string', 'max:2000']]);

        return $this->respond($request, $this->support->comment($request->user(), $found, $data['body']));
    }

    /** POST /support/goals/{goal}/start */
    public function start(Request $request, string $goal): JsonResponse
    {
        return $this->respond($request, $this->support->start($request->user(), $this->findGoal($request, $goal)));
    }

    /** POST /support/goals/{goal}/review { evidence } */
    public function review(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate(['evidence' => ['required', 'string', 'max:2000']]);

        return $this->respond($request, $this->support->review($request->user(), $found, $data['evidence']));
    }

    /** POST /support/goals/{goal}/continue { follow_up_on, note? } */
    public function continue(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate([
            'follow_up_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$this->attendance->today()->toDateString()],
            'note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        return $this->respond($request, $this->support->continue($request->user(), $found, $data['follow_up_on'], $data['note'] ?? null));
    }

    /** POST /support/goals/{goal}/complete { reflection } */
    public function complete(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate(['reflection' => ['required', 'string', 'max:2000']], [
            'reflection.required' => 'Write a short reflection: what helped, and what the student said about it.',
        ]);

        return $this->respond($request, $this->support->complete($request->user(), $found, $data['reflection']));
    }

    /** POST /support/goals/{goal}/close { reason } */
    public function close(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate(['reason' => ['required', 'string', 'max:1000']]);

        return $this->respond($request, $this->support->close($request->user(), $found, $data['reason']));
    }

    /** POST /support/goals/{goal}/revise { reason, ...changes } */
    public function revise(Request $request, string $goal): JsonResponse
    {
        $found = $this->findGoal($request, $goal);
        $data = $request->validate([...$this->planRules(required: false), 'reason' => ['required', 'string', 'max:1000']]);
        $reason = $data['reason'];
        unset($data['reason']);

        return $this->respond($request, $this->support->revise($request->user(), $found, $data, $reason));
    }

    /** @return array<string, mixed> */
    private function planRules(bool $required): array
    {
        $rule = $required ? 'required' : 'sometimes';

        return [
            'title' => [$rule, 'string', 'max:200'],
            'student_preference' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'action' => [$rule, 'string', 'max:1000'],
            'responsible' => [$rule, 'string', 'uuid'],
            'follow_up_on' => [$rule, 'date_format:Y-m-d', 'after_or_equal:'.$this->attendance->today()->toDateString()],
        ];
    }

    private function respond(Request $request, SupportGoal $goal): JsonResponse
    {
        return response()->json(['data' => $this->goal($goal, $request->user())]);
    }

    /** A student in the user's circle, or 404. */
    private function student(Request $request, string $publicId): Student
    {
        $student = Student::where('public_id', $publicId)->first();
        if (! $student || ! $this->circle->contains($request->user(), $student)) {
            abort(404, 'Student not found.');
        }

        return $student;
    }

    /** A goal of a student in the user's circle, or 404. */
    private function findGoal(Request $request, string $publicId): SupportGoal
    {
        $goal = SupportGoal::where('public_id', $publicId)->with('student')->first();
        if (! $goal || ! $this->circle->contains($request->user(), $goal->student)) {
            abort(404, 'Goal not found.');
        }

        return $goal;
    }

    /** @return array<string, mixed> */
    private function goal(SupportGoal $goal, User $user): array
    {
        $goal->loadMissing('proposer', 'responsible', 'events.user');
        $person = fn (?User $u) => $u ? ['id' => $u->public_id, 'name' => $u->name, 'role' => $u->role->value] : null;

        return [
            'id' => $goal->public_id,
            'title' => $goal->title,
            'student_preference' => $goal->student_preference,
            'action' => $goal->action,
            'responsible' => $person($goal->responsible),
            'follow_up_on' => $goal->follow_up_on->toDateString(),
            // An active goal past its follow-up date is waiting for a review.
            'follow_up_due' => $goal->status->value === 'active' && $goal->follow_up_on->toDateString() <= $this->attendance->today()->toDateString(),
            'status' => $goal->status->value,
            'revision' => $goal->revision,
            'proposed_by' => $person($goal->proposer),
            'created_at' => $goal->created_at->toIso8601String(),
            'can' => $this->support->abilities($user, $goal),
            'events' => $goal->events->map(fn (SupportGoalEvent $e) => [
                'type' => $e->type,
                'by' => $person($e->user),
                'at' => $e->created_at->toIso8601String(),
                'body' => $e->body,
                'details' => $e->details,
                'revision' => $e->revision,
            ])->values(),
        ];
    }
}
