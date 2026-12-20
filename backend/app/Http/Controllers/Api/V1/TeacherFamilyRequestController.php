<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\FamilyRequestOutcome;
use App\Enums\FamilyRequestStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\FamilyRequestResource;
use App\Models\FamilyRequest;
use App\Services\FamilyRequestService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/**
 * Family requests handed to the signed-in teacher (FamilyRequestService),
 * for students they still teach. Anything else is a 404.
 */
class TeacherFamilyRequestController extends Controller
{
    private const RELATIONS = [
        'guardian.user', 'owner',
        'student.currentEnrollment.section.schoolClass', 'student.currentEnrollment.section.academicYear',
    ];

    public function __construct(private readonly FamilyRequestService $requests) {}

    /** GET /my/family-requests?status=open (default) | resolved: waiting ones oldest first, answered ones newest first. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate(['status' => ['sometimes', Rule::in(['open', 'resolved'])]]);
        $open = $request->input('status', 'open') === 'open';

        return FamilyRequestResource::collection(
            $this->requests->ownedByTeacher($request->user())
                ->with(self::RELATIONS)
                ->where('status', $open ? FamilyRequestStatus::InProgress : FamilyRequestStatus::Resolved)
                ->orderBy('id', $open ? 'asc' : 'desc')
                ->paginate(25)
                ->withQueryString(),
        );
    }

    /** GET /my/family-requests/{family_request} */
    public function show(Request $request, string $familyRequest): FamilyRequestResource
    {
        return $this->present($this->find($request, $familyRequest));
    }

    /** POST /my/family-requests/{family_request}/resolve { outcome, response } */
    public function resolve(Request $request, string $familyRequest): FamilyRequestResource
    {
        $found = $this->find($request, $familyRequest);
        $data = $request->validate([
            'outcome' => ['required', Rule::enum(FamilyRequestOutcome::class)],
            'response' => ['required', 'string', 'max:2000'],
        ], ['response.required' => 'Write a response. The family will see it.']);

        return $this->present($this->requests->resolve(
            $request->user(), $found, FamilyRequestOutcome::from($data['outcome']), $data['response'],
        ));
    }

    /** POST /my/family-requests/{family_request}/hand-back: back to the school, unanswered. */
    public function handBack(Request $request, string $familyRequest): FamilyRequestResource
    {
        return $this->present($this->requests->handBack($request->user(), $this->find($request, $familyRequest)));
    }

    private function find(Request $request, string $publicId): FamilyRequest
    {
        return $this->requests->ownedByTeacher($request->user())->where('public_id', $publicId)->with('student')->first()
            ?? abort(404, 'Request not found.');
    }

    private function present(FamilyRequest $familyRequest): FamilyRequestResource
    {
        return new FamilyRequestResource($familyRequest->load(self::RELATIONS));
    }
}
