<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\GuardianRequest;
use App\Http\Resources\GuardianResource;
use App\Models\Guardian;
use App\Services\AccountService;
use App\Services\AuditLogger;
use App\Services\SafeDelete;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class GuardianController extends Controller
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccountService $accounts,
    ) {}

    /** GET /guardians?q=&per_page= (paginated, ordered by name). */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'q' => ['sometimes', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ]);

        $guardians = Guardian::query()
            ->with('user')
            ->join('users', 'users.id', '=', 'guardians.user_id')
            ->when($request->filled('q'), function ($query) use ($request) {
                $term = '%'.mb_strtolower($request->string('q')).'%';
                $query->where(fn ($q) => $q
                    ->whereRaw('LOWER(users.name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(users.email) LIKE ?', [$term]));
            })
            ->orderBy('users.name')
            ->select('guardians.*')
            ->paginate($request->integer('per_page', 25))
            ->withQueryString();

        return GuardianResource::collection($guardians);
    }

    public function store(GuardianRequest $request): GuardianResource
    {
        $guardian = DB::transaction(function () use ($request) {
            $user = $this->accounts->create(UserRole::Guardian, $request->validated());
            $guardian = Guardian::create(['user_id' => $user->id, 'phone' => $request->input('phone')]);
            $this->audit->created('user', $user);

            return $guardian;
        });

        return new GuardianResource($guardian->load('user', 'students'));
    }

    public function show(Guardian $guardian): GuardianResource
    {
        return new GuardianResource($guardian->load('user', 'students'));
    }

    public function update(GuardianRequest $request, Guardian $guardian): GuardianResource
    {
        DB::transaction(function () use ($request, $guardian) {
            $this->accounts->update($guardian->user, $request->validated());
            $this->audit->updated('user', $guardian->user);

            if ($request->has('phone')) {
                $guardian->update(['phone' => $request->input('phone')]);
                $this->audit->updated('guardian', $guardian);
            }
        });

        return new GuardianResource($guardian->load('user', 'students'));
    }

    /** Deleting the account also removes the guardian's links to students. */
    public function destroy(Guardian $guardian): Response
    {
        SafeDelete::run(function () use ($guardian) {
            $user = $guardian->user;
            $user->tokens()->delete();
            $user->delete(); // cascades to guardians and guardian_students
            $this->audit->deleted('user', $user);
        }, 'This guardian has requests, portfolio entries or other records. Deactivate the account instead of deleting.');

        return response()->noContent();
    }
}
