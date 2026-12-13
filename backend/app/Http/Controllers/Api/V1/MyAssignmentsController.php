<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\TeacherAssignmentResource;
use App\Models\AcademicYear;
use App\Models\TeacherAssignment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * GET /my/assignments: the signed-in teacher's active assignments.
 * The teacher is always taken from the token, never from the request.
 */
class MyAssignmentsController extends Controller
{
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $teacher = $request->user()->teacher;

        if (! $teacher) {
            return TeacherAssignmentResource::collection(collect());
        }

        $assignments = TeacherAssignmentController::ordered(TeacherAssignment::query())
            ->where('teacher_assignments.teacher_id', $teacher->id)
            ->where('teacher_assignments.is_active', true)
            // This year's classes only: next year's appear once that year is made current.
            // `?years=all` adds earlier years, to correct a report the Main Admin reopened.
            ->when($request->query('years') !== 'all', fn ($q) => $q->where('sections.academic_year_id', AcademicYear::inEffect()?->id))
            ->with([
                'section' => fn ($q) => $q->withCount('enrollments'),
                'section.schoolClass',
                'section.academicYear',
                'subject',
            ])
            ->get();

        return TeacherAssignmentResource::collection($assignments);
    }
}
