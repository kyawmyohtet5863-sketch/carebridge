<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * POST /accounts/{account}/password-reset { reason }
 *
 * For someone who cannot sign in. Main Admin only: account management is not
 * grantable (Capability). The temporary password is made by the server, sent
 * back this once and never stored readable. A Main Admin's account is not
 * found here: see MainAdminController, which also asks for the caller's password.
 */
class PasswordResetController extends Controller
{
    public function __invoke(Request $request, string $account, AccountService $accounts): JsonResponse
    {
        $data = $request->validate(
            ['reason' => ['required', 'string', 'max:500']],
            ['reason.required' => 'Record how you checked who is asking.'],
        );

        $user = User::query()
            ->whereIn('role', [UserRole::SubAdmin, UserRole::Teacher, UserRole::Guardian])
            ->where('public_id', $account)
            ->firstOrFail();

        if (! $user->is_active) {
            abort(409, 'This account is deactivated. Reactivate it before setting a new password.');
        }

        return response()
            ->json(['data' => ['password' => $accounts->resetPassword($user, $data['reason'])]])
            ->header('Cache-Control', 'no-store, private');
    }
}
