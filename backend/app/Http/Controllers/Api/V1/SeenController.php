<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Services\SeenMarkers;
use App\Services\StudentCircle;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * POST /seen { topic: requests|portfolio, student?, as_of }: the person has
 * looked at a list, as it was at `as_of` (the list's `seen_as_of`).
 */
class SeenController extends Controller
{
    public function __construct(
        private readonly SeenMarkers $seen,
        private readonly StudentCircle $circle,
    ) {}

    public function __invoke(Request $request): Response
    {
        $data = $request->validate([
            'topic' => ['required', 'in:requests,portfolio'],
            'student' => ['required_if:topic,portfolio', 'nullable', 'string'],
            'as_of' => ['required', 'date'],
        ]);
        $user = $request->user();

        if ($data['topic'] === 'requests') {
            if ($user->role !== UserRole::Guardian) {
                abort(403, 'Only families have requests to look at.');
            }
            $key = SeenMarkers::REQUESTS;
        } else {
            $student = Student::where('public_id', $data['student'])->first();
            if (! $student || ! $this->circle->contains($user, $student)) {
                abort(404, 'Student not found.');
            }
            $key = SeenMarkers::portfolio($student->public_id);
        }

        $this->seen->markSeen($user, $key, CarbonImmutable::parse($data['as_of']));

        return response()->noContent();
    }
}
