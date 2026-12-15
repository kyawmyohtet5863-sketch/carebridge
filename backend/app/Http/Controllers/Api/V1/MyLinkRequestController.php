<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\LinkRequestStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SubmitLinkRequest;
use App\Http\Resources\MyLinkRequestResource;
use App\Models\Guardian;
use App\Models\LinkRequest;
use App\Services\GuardianLinkService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * A guardian's own link requests. The guardian always comes from the token;
 * anyone else's request is a 404.
 */
class MyLinkRequestController extends Controller
{
    public function __construct(private readonly GuardianLinkService $links) {}

    /** GET /my/link-requests */
    public function index(Request $request): AnonymousResourceCollection
    {
        return MyLinkRequestResource::collection(
            LinkRequest::query()
                ->where('guardian_id', $this->guardian($request)->id)
                ->orderByDesc('created_at')->orderByDesc('id')
                ->limit(50)
                ->get(),
        );
    }

    /** POST /my/link-requests */
    public function store(SubmitLinkRequest $request): JsonResponse
    {
        $linkRequest = $this->links->submit($this->guardian($request), $request->validated());

        return (new MyLinkRequestResource($linkRequest->refresh()))->response()->setStatusCode(201);
    }

    /** POST /my/link-requests/{id}/withdraw */
    public function withdraw(Request $request, string $linkRequest): MyLinkRequestResource
    {
        $own = LinkRequest::query()
            ->where('guardian_id', $this->guardian($request)->id)
            ->where('public_id', $linkRequest)
            ->first();
        if (! $own) {
            abort(404, 'Request not found.');
        }
        if ($own->status !== LinkRequestStatus::Pending) {
            abort(409, 'Only a request that is still waiting can be withdrawn.');
        }

        return new MyLinkRequestResource($this->links->withdraw($own));
    }

    private function guardian(Request $request): Guardian
    {
        return $request->user()->guardian ?? abort(403, 'This account has no guardian profile.');
    }
}
