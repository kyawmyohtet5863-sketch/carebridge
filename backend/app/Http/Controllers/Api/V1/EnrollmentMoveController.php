<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\Enrollment;
use App\Models\Section;
use App\Models\Student;
use App\Services\AccessService;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Moving a class up: enrol the students of one section in a section of
 * another year in one go (planning report v1.1, section 6: academic years
 * with effective dates, historical enrollment preserved).
 *
 * - Needs `students.manage` for both sections.
 * - Only students enrolled in the "from" section, and still active.
 * - Enrolling adds an enrollment for the target year; the earlier year's
 *   enrollment is kept. A student already in another section that year is
 *   moved, as on the student's own page. Each change is audited.
 * - It changes nobody's current class until the target year is marked
 *   current (Student::currentEnrollment).
 */
class EnrollmentMoveController extends Controller
{
    private const SECTION = ['schoolClass', 'academicYear'];

    public function __construct(
        private readonly AccessService $access,
        private readonly AuditLogger $audit,
    ) {}

    /** GET /enrollment-moves?from_section_id=&to_section_id= */
    public function show(Request $request): JsonResponse
    {
        [$from, $to] = $this->sections($request);

        return response()->json(['data' => $this->preview($from, $to)]);
    }

    /** POST /enrollment-moves { from_section_id, to_section_id, students: [uuid] } */
    public function store(Request $request): JsonResponse
    {
        [$from, $to] = $this->sections($request);
        $data = $request->validate([
            'students' => ['required', 'array', 'min:1', 'max:200'],
            'students.*' => ['string', 'distinct'],
        ]);

        $students = $this->studentsOf($from)->whereIn('public_id', $data['students']);
        if ($students->count() !== count($data['students'])) {
            throw CodedValidationException::withCodes([
                'students' => ['enrollment_move_student_not_in_section', 'Choose students who are in the class you are moving from.'],
            ]);
        }

        $counts = ['enrolled' => 0, 'moved' => 0, 'unchanged' => 0];
        DB::transaction(function () use ($students, $to, &$counts) {
            foreach ($students as $student) {
                $enrollment = Enrollment::firstOrNew(['student_id' => $student->id, 'academic_year_id' => $to->academic_year_id]);
                if ($enrollment->exists && $enrollment->section_id === $to->id) {
                    $counts['unchanged']++;

                    continue;
                }
                $isNew = ! $enrollment->exists;
                $enrollment->section_id = $to->id;
                $enrollment->save();
                $isNew ? $this->audit->created('enrollment', $enrollment) : $this->audit->updated('enrollment', $enrollment);
                $counts[$isNew ? 'enrolled' : 'moved']++;
            }
        });

        return response()->json(['data' => [...$counts, ...$this->preview($from, $to)]]);
    }

    /** @return array{0: Section, 1: Section} */
    private function sections(Request $request): array
    {
        $data = $request->validate([
            'from_section_id' => ['required', 'integer', 'exists:sections,id'],
            'to_section_id' => ['required', 'integer', 'exists:sections,id', 'different:from_section_id'],
        ]);
        $user = $request->user();
        $this->access->authorize($user, Capability::StudentsManage, (int) $data['from_section_id']);
        $this->access->authorize($user, Capability::StudentsManage, (int) $data['to_section_id']);

        return [
            Section::with(self::SECTION)->findOrFail($data['from_section_id']),
            Section::with(self::SECTION)->findOrFail($data['to_section_id']),
        ];
    }

    /** Active students enrolled in the section, by student number. @return Collection<int, Student> */
    private function studentsOf(Section $section): Collection
    {
        return Student::query()
            ->where('is_active', true)
            ->whereHas('enrollments', fn ($q) => $q->where('section_id', $section->id))
            ->orderBy('student_number')
            ->get();
    }

    /** @return array<string, mixed> */
    private function preview(Section $from, Section $to): array
    {
        $students = $this->studentsOf($from);
        $inTargetYear = Enrollment::query()
            ->where('academic_year_id', $to->academic_year_id)
            ->whereIn('student_id', $students->pluck('id'))
            ->with(array_map(fn ($r) => "section.{$r}", self::SECTION))
            ->get()
            ->keyBy('student_id');

        return [
            'from' => new SectionResource($from),
            'to' => new SectionResource($to),
            'students' => $students->map(fn (Student $s) => [
                'id' => $s->public_id,
                'student_number' => $s->student_number,
                'name' => $s->name,
                // Their class in the target year already, if any.
                'in_target_year' => ($e = $inTargetYear->get($s->id)) ? new SectionResource($e->section) : null,
            ])->values(),
        ];
    }
}
