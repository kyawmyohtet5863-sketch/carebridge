<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AccountService;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

/**
 * Administration > People > Main Admins (planning report v1.1, section 4: a
 * Main Admin grants roles but "cannot remove last active Main Admin").
 *
 * Main Admin only. Every change needs a reason and the caller's own password:
 * an unattended computer must not be enough to make someone a Main Admin.
 * Nobody changes their own account here, so the caller always remains and the
 * school is never left without an active Main Admin.
 */
class MainAdminController extends Controller
{
    public function __construct(
        private readonly AccountService $accounts,
        private readonly AuditLogger $audit,
    ) {}

    /** GET /main-admins */
    public function index(): JsonResponse
    {
        $users = User::query()->where('role', UserRole::MainAdmin)->orderBy('name')->orderBy('id')->get();

        return response()->json(['data' => $users->map(fn (User $u) => $this->present($u))->all()]);
    }

    /** POST /main-admins { name, email, password, reason, current_password } */
    public function store(Request $request): JsonResponse
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => strtolower(trim($request->input('email')))]);
        }
        $data = $this->confirmed($request, [
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', Password::min(8)],
        ]);

        $user = DB::transaction(function () use ($request, $data) {
            $this->lockAdmins($request->user());
            $user = $this->accounts->create(UserRole::MainAdmin, $data);
            $this->audit->record('user.main_admin_added', $user, null, [
                'name' => $user->name, 'email' => $user->email, 'reason' => $data['reason'],
            ]);

            return $user;
        });

        return response()->json(['data' => $this->present($user)], 201);
    }

    /** PATCH /main-admins/{id} { is_active, reason, current_password }. Deactivating signs them out everywhere. */
    public function update(Request $request, string $mainAdmin): JsonResponse
    {
        $user = $this->other($request, $mainAdmin);
        $data = $this->confirmed($request, ['is_active' => ['required', 'boolean']]);
        $active = (bool) $data['is_active'];

        DB::transaction(function () use ($request, $user, $active, $data) {
            $this->lockAdmins($request->user());
            $user->refresh();
            if ($user->is_active === $active) {
                return;
            }
            $this->accounts->update($user, ['is_active' => $active]);
            $this->audit->record(
                $active ? 'user.main_admin_reactivated' : 'user.main_admin_deactivated',
                $user, null, ['reason' => $data['reason']],
            );
        });

        return response()->json(['data' => $this->present($user)]);
    }

    /** POST /main-admins/{id}/password-reset { reason, current_password }: as PasswordResetController. */
    public function resetPassword(Request $request, string $mainAdmin): JsonResponse
    {
        $user = $this->other($request, $mainAdmin);
        $data = $this->confirmed($request);
        if (! $user->is_active) {
            abort(409, 'This account is deactivated. Reactivate it before setting a new password.');
        }

        return response()
            ->json(['data' => ['password' => $this->accounts->resetPassword($user, $data['reason'])]])
            ->header('Cache-Control', 'no-store, private');
    }

    /**
     * The fields, a reason, and proof that it is really the caller.
     *
     * @param  array<string, mixed>  $rules
     * @return array<string, mixed>
     */
    private function confirmed(Request $request, array $rules = []): array
    {
        $data = $request->validate([
            ...$rules,
            'reason' => ['required', 'string', 'max:500'],
            'current_password' => ['required', 'string', 'max:255'],
        ]);
        if (! Hash::check($data['current_password'], $request->user()->password)) {
            throw CodedValidationException::withCodes([
                'current_password' => ['current_password', 'This is not your current password.'],
            ]);
        }

        return $data;
    }

    /** Another Main Admin. One's own account is changed by another Main Admin, or on one's own account page. */
    private function other(Request $request, string $publicId): User
    {
        $user = User::query()->where('role', UserRole::MainAdmin)->where('public_id', $publicId)->firstOrFail();
        if ($user->is($request->user())) {
            abort(409, 'You cannot change your own account here. Ask another Main Admin.');
        }

        return $user;
    }

    /**
     * One change at a time, and only by someone who is still a Main Admin: two
     * Main Admins deactivating each other at once must not leave the school without one.
     */
    private function lockAdmins(User $actor): void
    {
        $active = User::query()->where('role', UserRole::MainAdmin)->orderBy('id')->lockForUpdate()->get()
            ->first(fn (User $u) => $u->is($actor) && $u->is_active);
        if (! $active) {
            abort(403, 'You do not have permission to perform this action.');
        }
    }

    /** @return array<string, mixed> */
    private function present(User $user): array
    {
        return [
            'id' => $user->public_id,
            'name' => $user->name,
            'email' => $user->email,
            'is_active' => $user->is_active,
        ];
    }
}
