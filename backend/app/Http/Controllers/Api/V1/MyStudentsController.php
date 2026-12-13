<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PortfolioStatus;
use App\Enums\SupportGoalStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\PortfolioEntry;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Models\TeacherAssignment;
use App\Services\AttendanceService;
use App\Services\StudentCircle;
use App\Services\SupportGoalView;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * My students (planning report v1.1, section 3, Teacher: "View permitted
 * student context and verified family links"). The students in the sections
 * the signed-in teacher teaches now (StudentCircle), with what a teacher
 * needs to work with them and their family.
 *
 * Deliberately left out: dates of birth and contact details. The family is
 * reached through the school's own channels and family requests, not from
 * this page. A student outside the teacher's sections is a 404.
 */
class MyStudentsController extends Controller
{
    private const SECTION = ['currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear'];

    public function __construct(
        private readonly StudentCircle $circle,
        private readonly AttendanceService $attendance,
        private readonly SupportGoalView $goals,
    ) {}

    /** GET /my/students: by section, then name, with how many verified family members each has. */
    public function index(Request $request): JsonResponse
    {
        $students = $this->circle->studentsFor($request->user())
            ->with(self::SECTION)
            ->withCount(['guardians as family_count' => fn ($q) => $q->whereHas('user', fn ($u) => $u->where('is_active', true))])
            ->orderBy('name')
            ->get()
            ->sortBy(fn (Student $s) => [$s->currentEnrollment?->section?->schoolClass?->grade_level ?? 0, $s->currentEnrollment?->section?->name ?? '', $s->name])
            ->values();

        return response()->json([
            'data' => $students->map(fn (Student $s) => [
                ...$this->summary($s),
                'family_count' => (int) $s->getAttribute('family_count'),
            ]),
        ]);
    }

    /** GET /my/students/{student} */
    public function show(Request $request, string $student): JsonResponse
    {
        $user = $request->user();
        $child = Student::where('public_id', $student)->with(self::SECTION)->first();
        if (! $child || ! $this->circle->contains($user, $child)) {
            abort(404, 'Student not found.');
        }
        $sectionId = $child->currentEnrollment?->section_id;
        $today = $this->attendance->today();
        $from = $today->startOfMonth();
        $members = $this->circle->members($child);
        $goals = SupportGoal::where('student_id', $child->id)->get();
        $open = $goals->filter(fn (SupportGoal $g) => $g->status->isOpen());

        return response()->json([
            'data' => [
                'student' => $this->summary($child),
                'your_subjects' => TeacherAssignment::query()
                    ->where('section_id', $sectionId)
                    ->where('is_active', true)
                    ->whereHas('teacher', fn ($q) => $q->where('user_id', $user->id))
                    ->with('subject')
                    ->get()
                    ->pluck('subject.name')
                    ->sort()
                    ->values(),
                'family' => $child->guardians()->with('user')->get()
                    ->filter(fn ($g) => $g->user?->is_active)
                    ->sortBy(fn ($g) => $g->user->name)
                    ->map(fn ($g) => [
                        'name' => $g->user->name,
                        'relationship' => (string) $g->pivot->relationship,
                        'verified_on' => $g->pivot->verified_at ? substr((string) $g->pivot->verified_at, 0, 10) : null,
                    ])->values(),
                'teachers' => $members->where('role', 'teacher')->map(fn (array $m) => [
                    'name' => $m['user']->name,
                    'subjects' => $m['detail'],
                    'is_you' => $m['user']->id === $user->id,
                ])->values(),
                'attendance' => [
                    'from' => $from->toDateString(),
                    'to' => $today->toDateString(),
                    'totals' => [
                        'present' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0,
                        ...($this->attendance->summary(collect([$child]), $from, $today)->get($child->id) ?? []),
                    ],
                ],
                'support' => [
                    'open' => $open->count(),
                    'waiting_for_agreement' => $open->where('status', SupportGoalStatus::Proposed)->count(),
                    'past_follow_up' => $open->filter(fn (SupportGoal $g) => $this->goals->isPastFollowUp($g))->count(),
                ],
                'portfolio' => [
                    'yours' => PortfolioEntry::where('student_id', $child->id)->where('author_id', $user->id)->count(),
                    'shared_with_you' => PortfolioEntry::where('student_id', $child->id)
                        ->where('author_id', '!=', $user->id)
                        ->where('status', PortfolioStatus::Shared)
                        ->whereHas('audience', fn ($q) => $q->where('users.id', $user->id))
                        ->count(),
                ],
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function summary(Student $student): array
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
