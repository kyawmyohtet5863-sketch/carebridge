<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\LinkRequestStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ApproveLinkRequest;
use App\Http\Resources\GuardianLinkResource;
use App\Http\Resources\LinkRequestResource;
use App\Http\Resources\SectionResource;
use App\Models\LinkRequest;
use App\Models\Student;
use App\Services\GuardianLinkService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/**
 * The school's queue of guardian link requests. Verifiers need
 * `guardian_links.verify` for the matched student's section; requests that
 * match no student are only visible school-wide (GuardianLinkService).
 */
class LinkRequestController extends Controller
{
    private const RELATIONS = [
        'guardian.user', 'decider',
        'student.currentEnrollment.section.schoolClass', 'student.currentEnrollment.section.academicYear',
    ];

    public function __construct(private readonly GuardianLinkService $links) {}

    /** GET /link-requests?status=pending (default) | approved | rejected | withdrawn | all */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'status' => ['sometimes', Rule::in([...array_column(LinkRequestStatus::cases(), 'value'), 'all'])],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ]);
        $status = $request->input('status', LinkRequestStatus::Pending->value);

        $requests = $this->links->visibleRequests($request->user())
            ->with(self::RELATIONS)
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            // The queue: oldest waiting first. History: most recent first.
            ->when($status === LinkRequestStatus::Pending->value,
                fn ($q) => $q->orderBy('created_at')->orderBy('id'),
                fn ($q) => $q->orderByDesc('updated_at')->orderByDesc('id'))
            ->paginate($request->integer('per_page', 25))
            ->withQueryString();

        return LinkRequestResource::collection($requests);
    }

    /** GET /link-requests/{id} */
    public function show(Request $request, LinkRequest $linkRequest): LinkRequestResource
    {
        $this->links->authorizeVerify($request->user(), $linkRequest->student);

        return new LinkRequestResource($linkRequest->load(self::RELATIONS));
    }

    /**
     * GET /link-requests/{id}/lookup?student_number=
     * Find the right student when the guardian's number did not match (or
     * matched the wrong child). Only students the verifier may verify.
     */
    public function lookup(Request $request, LinkRequest $linkRequest): JsonResponse
    {
        $this->links->authorizeVerify($request->user(), $linkRequest->student);
        $data = $request->validate(['student_number' => ['required', 'string', 'max:50']]);

        $student = Student::query()
            ->with('currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear')
            ->whereRaw('UPPER(student_number) = ?', [mb_strtoupper(trim($data['student_number']))])
            ->first();
        if (! $student || ! $this->links->canVerify($request->user(), $student)) {
            abort(404, 'No student with that number that you can verify.');
        }

        return response()->json(['data' => [
            'id' => $student->public_id,
            'student_number' => $student->student_number,
            'name' => $student->name,
            'date_of_birth' => $student->date_of_birth?->toDateString(),
            'section' => $student->currentEnrollment ? new SectionResource($student->currentEnrollment->section) : null,
        ]]);
    }

    /** POST /link-requests/{id}/approve */
    public function approve(ApproveLinkRequest $request, LinkRequest $linkRequest): JsonResponse
    {
        $link = $this->links->approve($linkRequest, $request->user(), $request->validated());

        return response()->json(['data' => [
            'request' => (new LinkRequestResource($linkRequest->fresh()->load(self::RELATIONS)))->resolve(),
            'link' => (new GuardianLinkResource($link->load('guardian.user', 'verifier', 'revoker')))->resolve(),
        ]]);
    }

    /** POST /link-requests/{id}/reject { reason } */
    public function reject(Request $request, LinkRequest $linkRequest): LinkRequestResource
    {
        $data = $request->validate(
            ['reason' => ['required', 'string', 'max:500']],
            ['reason.required' => 'Record why this request is being rejected. The family does not see it.'],
        );

        $this->links->reject($linkRequest, $request->user(), $data['reason']);

        return new LinkRequestResource($linkRequest->fresh()->load(self::RELATIONS));
    }
}
