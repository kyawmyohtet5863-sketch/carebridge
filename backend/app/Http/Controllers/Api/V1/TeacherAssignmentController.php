<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\TeacherAssignmentRequest;
use App\Http\Resources\TeacherAssignmentResource;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Services\AccessService;
use App\Services\AuditLogger;
use App\Services\SafeDelete;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Teacher assignments decide which teacher may record attendance and results
 * for which section and subject, so every change is audited.
 */
class TeacherAssignmentController extends Controller
{
    public const RELATIONS = ['teacher.user', 'section.schoolClass', 'section.academicYear', 'subject'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccessService $access,
    ) {}

    /** GET /teacher-assignments?teacher_id=&section_id=&academic_year_id= */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'teacher_id' => ['sometimes', 'uuid'],
            'section_id' => ['sometimes', 'integer'],
            'academic_year_id' => ['sometimes', 'integer'],
        ]);

        $allowed = $this->access->sectionsFor($request->user(), Capability::AssignmentsManage);
        if ($allowed === []) {
            abort(403, 'You do not have permission to manage teacher assignments.');
        }

        $assignments = self::ordered(TeacherAssignment::query())
            ->with(self::RELATIONS)
            ->when($allowed !== null, fn ($q) => $q->whereIn('teacher_assignments.section_id', $allowed))
            ->when($request->filled('teacher_id'), fn ($q) => $q->whereHas(
                'teacher.user',
                fn ($u) => $u->where('public_id', $request->string('teacher_id')),
            ))
            ->when($request->filled('section_id'), fn ($q) => $q->where('teacher_assignments.section_id', $request->integer('section_id')))
            ->when($request->filled('academic_year_id'), fn ($q) => $q->where('sections.academic_year_id', $request->integer('academic_year_id')))
            ->get();

        return TeacherAssignmentResource::collection($assignments);
    }

    public function store(TeacherAssignmentRequest $request): TeacherAssignmentResource
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage, $request->integer('section_id'));

        $teacher = Teacher::whereHas('user', fn ($q) => $q->where('public_id', $request->string('teacher_id')))->firstOrFail();

        $exists = TeacherAssignment::where([
            'teacher_id' => $teacher->id,
            'section_id' => $request->integer('section_id'),
            'subject_id' => $request->integer('subject_id'),
        ])->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'subject_id' => ['This teacher is already assigned to this subject in this section.'],
            ]);
        }

        $assignment = DB::transaction(function () use ($request, $teacher) {
            $assignment = TeacherAssignment::create([
                'teacher_id' => $teacher->id,
                'section_id' => $request->integer('section_id'),
                'subject_id' => $request->integer('subject_id'),
            ]);
            $this->audit->created('teacher_assignment', $assignment);

            return $assignment;
        });

        return new TeacherAssignmentResource($assignment->load(self::RELATIONS));
    }

    public function show(Request $request, TeacherAssignment $teacherAssignment): TeacherAssignmentResource
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage, $teacherAssignment->section_id);

        return new TeacherAssignmentResource($teacherAssignment->load(self::RELATIONS));
    }

    /** PATCH: switch the assignment on or off. */
    public function update(TeacherAssignmentRequest $request, TeacherAssignment $teacherAssignment): TeacherAssignmentResource
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage, $teacherAssignment->section_id);

        DB::transaction(function () use ($request, $teacherAssignment) {
            $teacherAssignment->update(['is_active' => $request->boolean('is_active')]);
            $this->audit->updated('teacher_assignment', $teacherAssignment);
        });

        return new TeacherAssignmentResource($teacherAssignment->load(self::RELATIONS));
    }

    /**
     * Records keep their own recorded_by / entered_by, so removing an
     * assignment never loses who entered existing attendance or results.
     * One that is in the timetable is not removed (409).
     */
    public function destroy(Request $request, TeacherAssignment $teacherAssignment): Response
    {
        $this->access->authorize($request->user(), Capability::AssignmentsManage, $teacherAssignment->section_id);

        SafeDelete::run(function () use ($teacherAssignment) {
            $teacherAssignment->delete();
            $this->audit->deleted('teacher_assignment', $teacherAssignment);
        }, 'This assignment is in the timetable. Take its lessons out first, or deactivate the assignment instead.');

        return response()->noContent();
    }

    /**
     * Order by grade, section, then subject, the way a timetable reads.
     *
     * @param  Builder<TeacherAssignment>  $query
     * @return Builder<TeacherAssignment>
     */
    public static function ordered(Builder $query): Builder
    {
        return $query
            ->join('sections', 'sections.id', '=', 'teacher_assignments.section_id')
            ->join('classes', 'classes.id', '=', 'sections.class_id')
            ->join('subjects', 'subjects.id', '=', 'teacher_assignments.subject_id')
            ->orderBy('classes.grade_level')
            ->orderBy('sections.name')
            ->orderBy('subjects.name')
            ->select('teacher_assignments.*');
    }
}
