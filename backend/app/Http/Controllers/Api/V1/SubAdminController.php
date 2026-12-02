<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AccessGrantRequest;
use App\Http\Requests\Api\V1\SubAdminRequest;
use App\Http\Resources\AccessGrantResource;
use App\Models\AccessGrant;
use App\Models\User;
use App\Services\AccountService;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Administration > People and access > Sub-admin access (planning report v1.1,
 * section 6). Main Admin only: a Sub-admin can never change their own access
 * or give access to anyone else.
 */
class SubAdminController extends Controller
{
    private const GRANT_RELATIONS = ['section.schoolClass', 'section.academicYear', 'grantor', 'revoker'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccountService $accounts,
    ) {}

    /** GET /access/capabilities: what can be granted, for the grant form. */
    public function capabilities(): JsonResponse
    {
        return response()->json([
            'data' => array_map(fn (Capability $c) => [
                'value' => $c->value,
                'label' => $c->label(),
                'description' => $c->description(),
                'school_wide_only' => $c->isSchoolWideOnly(),
            ], Capability::cases()),
        ]);
    }

    /** GET /sub-admins: every Sub-admin with their current (active) access. */
    public function index(): JsonResponse
    {
        $users = User::query()->where('role', UserRole::SubAdmin)->orderBy('name')->get();
        $grants = AccessGrant::query()->active()->with(self::GRANT_RELATIONS)
            ->whereIn('user_id', $users->pluck('id'))->orderBy('id')->get()->groupBy('user_id');

        return response()->json([
            'data' => $users->map(fn (User $u) => $this->present($u, $grants->get($u->id, collect())))->values(),
        ]);
    }

    public function store(SubAdminRequest $request): JsonResponse
    {
        $user = DB::transaction(function () use ($request) {
            $user = $this->accounts->create(UserRole::SubAdmin, $request->validated());
            $this->audit->created('user', $user);

            return $user;
        });

        return response()->json(['data' => $this->present($user, collect())], 201);
    }

    /** PATCH /sub-admins/{id}: name, email, password, or is_active. Deactivating signs them out everywhere. */
    public function update(SubAdminRequest $request, string $subAdmin): JsonResponse
    {
        $user = $this->subAdmin($subAdmin);
        $data = $request->validated();

        DB::transaction(function () use ($user, $data) {
            $this->accounts->update($user, $data);
            $this->audit->updated('user', $user);
        });

        return response()->json(['data' => $this->present($user, $this->activeGrants($user))]);
    }

    /** GET /sub-admins/{id}/grants: every grant, including revoked and expired ones (history). */
    public function grants(string $subAdmin): AnonymousResourceCollection
    {
        $user = $this->subAdmin($subAdmin);

        return AccessGrantResource::collection(
            AccessGrant::query()->with(self::GRANT_RELATIONS)->where('user_id', $user->id)->latest('id')->get(),
        );
    }

    /** POST /sub-admins/{id}/grants */
    public function grant(AccessGrantRequest $request, string $subAdmin): JsonResponse
    {
        $user = $this->subAdmin($subAdmin);
        $capability = Capability::from($request->string('capability'));
        $sectionId = $request->input('section_id');

        if ($user->is($request->user())) {
            abort(403, 'You cannot change your own access.');
        }

        // Refuse duplicates, including a section grant already covered by a school-wide one.
        $covered = AccessGrant::query()->active()
            ->where('user_id', $user->id)
            ->where('capability', $capability)
            ->where(fn ($q) => $q->whereNull('section_id')->when($sectionId !== null, fn ($q) => $q->orWhere('section_id', $sectionId)))
            ->exists();
        if ($covered) {
            throw ValidationException::withMessages([
                'capability' => ["{$user->name} already has this access for that scope."],
            ]);
        }

        $grant = DB::transaction(function () use ($request, $user, $capability, $sectionId) {
            $grant = AccessGrant::create([
                'user_id' => $user->id,
                'capability' => $capability,
                'section_id' => $sectionId,
                'reason' => $request->string('reason'),
                'expires_at' => $request->input('expires_at'),
                'granted_by' => $request->user()->id,
            ]);
            $this->audit->created('access_grant', $grant);

            return $grant;
        });

        return (new AccessGrantResource($grant->load(self::GRANT_RELATIONS)))->response()->setStatusCode(201);
    }

    /** POST /access-grants/{id}/revoke { reason }: applies on the Sub-admin's next request. */
    public function revoke(Request $request, AccessGrant $accessGrant): AccessGrantResource
    {
        $data = $request->validate(
            ['reason' => ['required', 'string', 'max:500']],
            ['reason.required' => 'Record why this access is being removed.'],
        );

        if ($accessGrant->revoked_at !== null) {
            throw ValidationException::withMessages(['reason' => ['This access has already been removed.']]);
        }

        DB::transaction(function () use ($request, $accessGrant, $data) {
            $accessGrant->revoked_at = now();
            $accessGrant->revoked_by = $request->user()->id;
            $accessGrant->revoke_reason = $data['reason'];
            $accessGrant->save();
            $this->audit->updated('access_grant', $accessGrant, 'revoked');
        });

        return new AccessGrantResource($accessGrant->load(self::GRANT_RELATIONS));
    }

    private function subAdmin(string $publicId): User
    {
        return User::query()->where('role', UserRole::SubAdmin)->where('public_id', $publicId)->firstOrFail();
    }

    /** @return Collection<int, AccessGrant> */
    private function activeGrants(User $user)
    {
        return AccessGrant::query()->active()->with(self::GRANT_RELATIONS)->where('user_id', $user->id)->orderBy('id')->get();
    }

    /**
     * @param  Collection<int, AccessGrant>  $grants
     * @return array<string, mixed>
     */
    private function present(User $user, $grants): array
    {
        return [
            'id' => $user->public_id,
            'name' => $user->name,
            'email' => $user->email,
            'is_active' => $user->is_active,
            'grants' => AccessGrantResource::collection($grants)->resolve(),
        ];
    }
}
