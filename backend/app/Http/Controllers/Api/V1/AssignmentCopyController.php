<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\Section;
use App\Models\TeacherAssignment;
use App\Services\AccessService;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Preparing next year's teaching: copy a section's active teacher
 * assignments into another section, usually the matching class next year
 * (planning report v1.1, section 3, Administration: "assign staff").
 *
 * - Needs `assignments.manage` for both sections.
 * - Only active assignments of active teachers are copied; one that already
 *   exists in the target section (active or not) is left as it is.
 * - Each new assignment is audited, as one made by hand would be.
 * - Teachers see the target section in their own lists only once its year
 *   is in effect (AcademicYear::inEffect).
 */
class AssignmentCopyController extends Controller
{
    private const SECTION = ['schoolClass', 'academicYear'];

    public function __construct(
        private readonly AccessService $access,
        private readonly AuditLogger $audit,
    ) {}

    /** GET /assignment-copies?from_section_id=&to_section_id= */
    public function show(Request $request): JsonResponse
    {
        [$from, $to] = $this->sections($request);

        return response()->json(['data' => $this->preview($from, $to)]);
    }

    /** POST /assignment-copies { from_section_id, to_section_id } */
    public function store(Request $request): JsonResponse
    {
        [$from, $to] = $this->sections($request);
        $created = 0;

        DB::transaction(function () use ($from, $to, &$created) {
            foreach ($this->rows($from, $to) as $row) {
                if ($row['status'] !== 'new') {
                    continue;
                }
                $assignment = TeacherAssignment::create([
                    'teacher_id' => $row['assignment']->teacher_id,
                    'section_id' => $to->id,
                    'subject_id' => $row['assignment']->subject_id,
                ]);
                $this->audit->created('teacher_assignment', $assignment);
                $created++;
            }
        });

        return response()->json(['data' => ['created' => $created, ...$this->preview($from, $to)]]);
    }

    /** @return array{0: Section, 1: Section} */
    private function sections(Request $request): array
    {
        $data = $request->validate([
            'from_section_id' => ['required', 'integer', 'exists:sections,id'],
            'to_section_id' => ['required', 'integer', 'exists:sections,id', 'different:from_section_id'],
        ]);
        $user = $request->user();
        $this->access->authorize($user, Capability::AssignmentsManage, (int) $data['from_section_id']);
        $this->access->authorize($user, Capability::AssignmentsManage, (int) $data['to_section_id']);

        return [
            Section::with(self::SECTION)->findOrFail($data['from_section_id']),
            Section::with(self::SECTION)->findOrFail($data['to_section_id']),
        ];
    }

    /**
     * The from section's active assignments, and what copying does with each:
     * `new`, `exists` (already in the target section) or `teacher_inactive`.
     *
     * @return list<array{assignment: TeacherAssignment, status: string}>
     */
    private function rows(Section $from, Section $to): array
    {
        $existing = TeacherAssignment::where('section_id', $to->id)->get()
            ->map(fn (TeacherAssignment $a) => "{$a->teacher_id}-{$a->subject_id}")
            ->all();

        return TeacherAssignment::query()
            ->where('section_id', $from->id)
            ->where('is_active', true)
            ->with('teacher.user', 'subject')
            ->get()
            ->sortBy(fn (TeacherAssignment $a) => [$a->subject->name, $a->teacher->user->name])
            ->map(fn (TeacherAssignment $a) => [
                'assignment' => $a,
                'status' => match (true) {
                    in_array("{$a->teacher_id}-{$a->subject_id}", $existing, true) => 'exists',
                    ! $a->teacher->user?->is_active => 'teacher_inactive',
                    default => 'new',
                },
            ])
            ->values()
            ->all();
    }

    /** @return array<string, mixed> */
    private function preview(Section $from, Section $to): array
    {
        return [
            'from' => new SectionResource($from),
            'to' => new SectionResource($to),
            'assignments' => array_map(fn (array $row) => [
                'teacher' => ['id' => $row['assignment']->teacher->user->public_id, 'name' => $row['assignment']->teacher->user->name],
                'subject' => ['id' => $row['assignment']->subject->id, 'name' => $row['assignment']->subject->name],
                'status' => $row['status'],
            ], $this->rows($from, $to)),
        ];
    }
}
