<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StudentRequest;
use App\Http\Resources\StudentResource;
use App\Models\Enrollment;
use App\Models\Section;
use App\Models\Student;
use App\Services\AccessService;
use App\Services\AuditLogger;
use App\Services\GuardianLinkService;
use App\Services\SafeDelete;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class StudentController extends Controller
{
    /** Relations needed to show a student's section. */
    private const SECTION = ['currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccessService $access,
        private readonly GuardianLinkService $links,
    ) {}

    /**
     * GET /students?q=&section_id=&is_active=&page=&per_page=
     * Paginated: the school may have hundreds of students. A Sub-admin with
     * `students.manage` for some sections only sees students currently
     * enrolled in those sections.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'q' => ['sometimes', 'string', 'max:100'],
            'section_id' => ['sometimes', 'integer'],
            'is_active' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ]);

        $allowed = $this->access->sectionsFor($request->user(), Capability::StudentsManage);
        if ($allowed === []) {
            abort(403, 'You do not have permission to manage students.');
        }

        $students = Student::query()
            ->with(self::SECTION)
            ->when($allowed !== null, fn ($q) => $q->whereHas(
                'currentEnrollment',
                fn ($e) => $e->whereIn('section_id', $allowed),
            ))
            ->when($request->filled('q'), function ($query) use ($request) {
                $term = '%'.mb_strtolower($request->string('q')).'%';
                $query->where(fn ($q) => $q
                    ->whereRaw('LOWER(name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(student_number) LIKE ?', [$term]));
            })
            ->when($request->filled('section_id'), fn ($q) => $q->whereHas(
                'enrollments',
                fn ($e) => $e->where('section_id', $request->integer('section_id')),
            ))
            ->when($request->has('is_active'), fn ($q) => $q->where('is_active', $request->boolean('is_active')))
            ->orderBy('student_number')
            ->paginate($request->integer('per_page', 25))
            ->withQueryString();

        return StudentResource::collection($students);
    }

    public function store(StudentRequest $request): StudentResource
    {
        // Only a school-wide grant may create a student without a section.
        $this->access->authorize($request->user(), Capability::StudentsManage, $request->integer('section_id') ?: null);

        $student = DB::transaction(function () use ($request) {
            $student = Student::create($request->safe()->except('section_id'));
            $this->audit->created('student', $student);

            if ($request->filled('section_id')) {
                $this->enroll($student, $request->integer('section_id'));
            }

            return $student;
        });

        return $this->present($request, $student);
    }

    public function show(Request $request, Student $student): StudentResource
    {
        $this->authorizeStudent($request, $student);

        return $this->present($request, $student);
    }

    public function update(StudentRequest $request, Student $student): StudentResource
    {
        $this->authorizeStudent($request, $student);
        if ($request->filled('section_id')) {
            // Moving a student needs permission for the new section too.
            $this->access->authorize($request->user(), Capability::StudentsManage, $request->integer('section_id'));
        }

        DB::transaction(function () use ($request, $student) {
            $student->update($request->safe()->except('section_id'));
            $this->audit->updated('student', $student);

            if ($request->filled('section_id')) {
                $this->enroll($student, $request->integer('section_id'));
            }
        });

        return $this->present($request, $student);
    }

    /**
     * Students with academic records are never deleted (the history must be
     * kept); they are deactivated instead with is_active = false.
     */
    public function destroy(Request $request, Student $student): Response
    {
        $this->authorizeStudent($request, $student);

        $hasRecords = $student->attendanceRecords()->exists()
            || $student->assessmentResults()->exists()
            || $student->monthlyReports()->exists();

        if ($hasRecords) {
            abort(409, 'This student has attendance, results, or reports. Deactivate the student instead of deleting.');
        }

        SafeDelete::run(function () use ($student) {
            $student->guardianLinks()->delete();
            $student->enrollments()->delete();
            $student->delete();
            $this->audit->deleted('student', $student);
        }, 'This student has portfolio entries, support goals, requests or other records. Deactivate the student instead of deleting.');

        return response()->noContent();
    }

    /**
     * Guardian contact details and links are only included for users who may
     * verify guardian links for this student.
     */
    private function present(Request $request, Student $student): StudentResource
    {
        $student->load(self::SECTION);
        if ($this->links->canVerify($request->user(), $student)) {
            $student->load('guardians.user');
        }

        return new StudentResource($student);
    }

    /** `students.manage` for the student's current section (or school-wide). */
    private function authorizeStudent(Request $request, Student $student): void
    {
        $this->access->authorize(
            $request->user(),
            Capability::StudentsManage,
            $student->currentEnrollment?->section_id,
        );
    }

    /**
     * Put the student in a section for that section's academic year. A student
     * has one enrollment per year, so moving sections within a year updates it.
     */
    private function enroll(Student $student, int $sectionId): void
    {
        $section = Section::findOrFail($sectionId);

        $enrollment = Enrollment::updateOrCreate(
            ['student_id' => $student->id, 'academic_year_id' => $section->academic_year_id],
            ['section_id' => $section->id],
        );

        if ($enrollment->wasRecentlyCreated) {
            $this->audit->created('enrollment', $enrollment);
        } else {
            $this->audit->updated('enrollment', $enrollment);
        }
    }
}
