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
 * The school's queue of family requests, for administrators with
 * `requests.manage` for the student's section (FamilyRequestService). A
 * request outside their sections is a 404.
 */
class FamilyRequestController extends Controller
{
    private const RELATIONS = [
        'guardian.user', 'owner',
        'student.latestEnrollment.section.schoolClass', 'student.latestEnrollment.section.academicYear',
    ];

    public function __construct(private readonly FamilyRequestService $requests) {}

    /** GET /family-requests?status=open (default) | submitted | in_progress | resolved | withdrawn | all */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'status' => ['sometimes', Rule::in(['open', 'all', ...array_column(FamilyRequestStatus::cases(), 'value')])],
        ]);
        $status = $request->input('status', 'open');
        $waiting = in_array($status, ['open', 'submitted', 'in_progress'], true);

        return FamilyRequestResource::collection(
            $this->requests->visibleTo($request->user())
                ->with(self::RELATIONS)
                ->when($status === 'open', fn ($q) => $q->whereIn('status', ['submitted', 'in_progress']))
                ->when(! in_array($status, ['open', 'all'], true), fn ($q) => $q->where('status', $status))
                // Waiting: oldest first. History: newest first.
                ->orderBy('id', $waiting ? 'asc' : 'desc')
                ->paginate(25)
                ->withQueryString(),
        );
    }

    /** GET /family-requests/{family_request} */
    public function show(Request $request, string $familyRequest): FamilyRequestResource
    {
        return $this->present($this->find($request, $familyRequest));
    }

    /** POST /family-requests/{family_request}/take { take_over? } */
    public function take(Request $request, string $familyRequest): FamilyRequestResource
    {
        $found = $this->find($request, $familyRequest);
        $request->validate(['take_over' => ['sometimes', 'boolean']]);

        return $this->present($this->requests->take($request->user(), $found, $request->boolean('take_over')));
    }

    /** POST /family-requests/{family_request}/resolve { outcome, response } */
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

    private function find(Request $request, string $publicId): FamilyRequest
    {
        return $this->requests->visibleTo($request->user())->where('public_id', $publicId)->first()
            ?? abort(404, 'Request not found.');
    }

    private function present(FamilyRequest $familyRequest): FamilyRequestResource
    {
        return new FamilyRequestResource($familyRequest->load(self::RELATIONS));
    }
}
