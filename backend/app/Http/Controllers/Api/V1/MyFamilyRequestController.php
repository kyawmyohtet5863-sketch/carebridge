<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\FamilyRequestTopic;
use App\Enums\FamilyRequestType;
use App\Http\Controllers\Controller;
use App\Http\Resources\MyFamilyRequestResource;
use App\Models\Guardian;
use App\Services\AttendanceService;
use App\Services\FamilyRequestService;
use App\Services\SeenMarkers;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/**
 * A guardian's own requests to the school. The guardian always comes from the
 * token; another child or anyone else's request is a 404.
 */
class MyFamilyRequestController extends Controller
{
    public function __construct(
        private readonly FamilyRequestService $requests,
        private readonly AttendanceService $attendance, // the school's "today"
        private readonly SeenMarkers $seen,
    ) {}

    /** GET /my/requests: newest first. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $asOf = now();
        $lastSeen = $this->seen->lastSeen($request->user(), SeenMarkers::REQUESTS);
        $page = $this->requests->ownedBy($this->guardian($request))
            ->with('student', 'owner')
            ->orderByDesc('id')
            ->paginate(25);
        // Answered since the guardian last looked.
        $page->getCollection()->each(fn ($r) => $r->setAttribute('is_new', SeenMarkers::isNew($r->resolved_at, $lastSeen)));

        return MyFamilyRequestResource::collection($page)
            ->additional(['seen_as_of' => $asOf->toIso8601String()]);
    }

    /** POST /my/children/{student}/requests { type, topic, details, related_on? } */
    public function store(Request $request, string $student): JsonResponse
    {
        $guardian = $this->guardian($request);
        $child = $guardian->students()->where('students.public_id', $student)->first()
            ?? abort(404, 'Student not found.');
        $data = $request->validate([
            'type' => ['required', Rule::enum(FamilyRequestType::class)],
            'topic' => ['required', Rule::enum(FamilyRequestTopic::class)],
            'details' => ['required', 'string', 'max:2000'],
            'related_on' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'before_or_equal:'.$this->attendance->today()->toDateString()],
        ]);

        return (new MyFamilyRequestResource($this->requests->submit($guardian, $child, $data)))
            ->response()->setStatusCode(201);
    }

    /** POST /my/requests/{family_request}/withdraw */
    public function withdraw(Request $request, string $familyRequest): MyFamilyRequestResource
    {
        $own = $this->requests->ownedBy($this->guardian($request))->where('public_id', $familyRequest)->first()
            ?? abort(404, 'Request not found.');

        return new MyFamilyRequestResource($this->requests->withdraw($own));
    }

    private function guardian(Request $request): Guardian
    {
        return $request->user()->guardian ?? abort(403, 'This account has no guardian profile.');
    }
}
