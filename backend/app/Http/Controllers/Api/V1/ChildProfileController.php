<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\FamilyRequestStatus;
use App\Enums\FamilyRequestTopic;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\Enrollment;
use App\Models\FamilyRequest;
use App\Services\StudentCircle;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /my/children/{student}/profile: what the school records about a linked
 * child, so the family can check it and ask for a correction (planning report
 * v1.1, section 3, Family: "Child profile").
 *
 * - Only a child linked to the signed-in guardian now; any other is a 404.
 * - This guardian's own link only. Other family members' links are evaluated
 *   independently and are not shown here.
 * - Teachers by name and subject, without contact details.
 * - Read only: corrections go through a family request, so the school
 *   checks them and the record keeps its own history.
 */
class ChildProfileController extends Controller
{
    public function __construct(private readonly StudentCircle $circle) {}

    public function show(Request $request, string $student): JsonResponse
    {
        $guardian = $request->user()->guardian ?? abort(403, 'This account has no guardian profile.');
        $child = $guardian->students()
            ->where('students.public_id', $student)
            ->with('currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear')
            ->first() ?? abort(404, 'Student not found.');

        $classes = $child->enrollments()
            ->with('section.schoolClass', 'section.academicYear')
            ->get()
            ->sortByDesc(fn (Enrollment $e) => $e->section->academicYear->starts_on);

        return response()->json([
            'data' => [
                'id' => $child->public_id,
                'student_number' => $child->student_number,
                'name' => $child->name,
                'date_of_birth' => $child->date_of_birth?->toDateString(),
                'is_active' => $child->is_active,
                'section' => $child->currentEnrollment?->section ? new SectionResource($child->currentEnrollment->section) : null,
                'classes' => $classes->map(fn (Enrollment $e) => new SectionResource($e->section))->values(),
                'link' => [
                    'relationship' => (string) $child->pivot->relationship,
                    'verified_on' => $child->pivot->verified_at ? substr((string) $child->pivot->verified_at, 0, 10) : null,
                    'expires_on' => $child->pivot->expires_at ? substr((string) $child->pivot->expires_at, 0, 10) : null,
                ],
                'teachers' => $this->circle->members($child)
                    ->where('role', 'teacher')
                    ->map(fn (array $m) => ['name' => $m['user']->name, 'subjects' => $m['detail']])
                    ->values(),
                // This guardian's open profile corrections, so they can see one is already on its way.
                'open_corrections' => FamilyRequest::query()
                    ->where('guardian_id', $guardian->id)
                    ->where('student_id', $child->id)
                    ->where('topic', FamilyRequestTopic::Profile)
                    ->whereIn('status', [FamilyRequestStatus::Submitted, FamilyRequestStatus::InProgress])
                    ->oldest('id')
                    ->get()
                    ->map(fn (FamilyRequest $r) => [
                        'id' => $r->public_id,
                        'details' => $r->details,
                        'status' => $r->status,
                        'submitted_at' => $r->created_at?->toIso8601String(),
                    ])->values(),
            ],
        ]);
    }
}
