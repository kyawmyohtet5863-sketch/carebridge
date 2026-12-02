<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StudentRequest;
use App\Http\Resources\StudentResource;
use App\Models\Enrollment;
use App\Models\Section;
use App\Models\Student;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class StudentController extends Controller
{
    /** Relations needed to show a student's section. */
    private const SECTION = ['latestEnrollment.section.schoolClass', 'latestEnrollment.section.academicYear'];

    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * GET /students?q=&section_id=&is_active=&page=&per_page=
     * Paginated: the school may have hundreds of students.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'q' => ['sometimes', 'string', 'max:100'],
            'section_id' => ['sometimes', 'integer'],
            'is_active' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ]);

        $students = Student::query()
            ->with(self::SECTION)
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
        $student = DB::transaction(function () use ($request) {
            $student = Student::create($request->safe()->except('section_id'));
            $this->audit->created('student', $student);

            if ($request->filled('section_id')) {
                $this->enroll($student, $request->integer('section_id'));
            }

            return $student;
        });

        return new StudentResource($student->load([...self::SECTION, 'guardians.user']));
    }

    public function show(Student $student): StudentResource
    {
        return new StudentResource($student->load([...self::SECTION, 'guardians.user']));
    }

    public function update(StudentRequest $request, Student $student): StudentResource
    {
        DB::transaction(function () use ($request, $student) {
            $student->update($request->safe()->except('section_id'));
            $this->audit->updated('student', $student);

            if ($request->filled('section_id')) {
                $this->enroll($student, $request->integer('section_id'));
            }
        });

        return new StudentResource($student->load([...self::SECTION, 'guardians.user']));
    }

    /**
     * Students with academic records are never deleted (the history must be
     * kept); they are deactivated instead with is_active = false.
     */
    public function destroy(Student $student): Response
    {
        $hasRecords = $student->attendanceRecords()->exists()
            || $student->assessmentResults()->exists()
            || $student->monthlyReports()->exists();

        if ($hasRecords) {
            abort(409, 'This student has attendance, results, or reports. Deactivate the student instead of deleting.');
        }

        DB::transaction(function () use ($student) {
            $student->guardians()->detach();
            $student->enrollments()->delete();
            $student->delete();
            $this->audit->deleted('student', $student);
        });

        return response()->noContent();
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
