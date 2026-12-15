<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\GuardianLinkRequest;
use App\Http\Resources\StudentResource;
use App\Models\Guardian;
use App\Models\Student;
use App\Services\AuditLogger;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Guardian-student links decide which children a guardian can see, so every
 * change is audited.
 */
class StudentGuardianController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** POST /students/{student}/guardians */
    public function store(GuardianLinkRequest $request, Student $student): StudentResource
    {
        $guardian = Guardian::whereHas('user', fn ($q) => $q->where('public_id', $request->string('guardian_id')))->firstOrFail();

        if ($guardian->isLinkedTo($student)) {
            throw ValidationException::withMessages([
                'guardian_id' => ['This guardian is already linked to the student.'],
            ]);
        }

        DB::transaction(function () use ($request, $student, $guardian) {
            $student->guardians()->attach($guardian->id, ['relationship' => $request->input('relationship')]);
            $this->audit->record('guardian_link.created', $student, null, [
                'guardian_user_id' => $guardian->user_id,
                'relationship' => $request->input('relationship'),
            ]);
        });

        return new StudentResource($student->load('guardians.user'));
    }

    /** DELETE /students/{student}/guardians/{guardian} */
    public function destroy(Student $student, Guardian $guardian): Response
    {
        if (! $guardian->isLinkedTo($student)) {
            abort(404, 'This guardian is not linked to the student.');
        }

        DB::transaction(function () use ($student, $guardian) {
            $student->guardians()->detach($guardian->id);
            $this->audit->record('guardian_link.deleted', $student, ['guardian_user_id' => $guardian->user_id], null);
        });

        return response()->noContent();
    }
}
