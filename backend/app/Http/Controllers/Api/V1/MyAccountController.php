<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Services\AccountService;
use App\Services\AuditLogger;
use App\Services\SignInLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * What every account manages for itself: its password and where it is signed
 * in (planning report v1.1, section 6). The account always comes from the
 * token; none of this changes a role or what the account may do.
 */
class MyAccountController extends Controller
{
    /** bcrypt ignores everything after this many bytes (a Myanmar letter is 3). */
    private const MAX_PASSWORD_BYTES = 72;

    public function __construct(
        private readonly AccountService $accounts,
        private readonly AuditLogger $audit,
        private readonly SignInLimit $limit,
    ) {}

    /**
     * PUT /me/password { current_password, password, password_confirmation }
     * Signs out every other device: someone may have known the old password.
     */
    public function updatePassword(Request $request): Response
    {
        $data = $request->validate([
            'current_password' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'max:255', 'confirmed'],
        ], ['password.confirmed' => 'The two new passwords are not the same.']);

        $user = $request->user();
        if (! Hash::check($data['current_password'], $user->password)) {
            throw CodedValidationException::withCodes([
                'current_password' => ['current_password', 'This is not your current password.'],
            ]);
        }
        if ($data['password'] === $data['current_password']) {
            throw CodedValidationException::withCodes([
                'password' => ['password_unchanged', 'Choose a password that is different from your current one.'],
            ]);
        }
        if (strlen($data['password']) > self::MAX_PASSWORD_BYTES) {
            throw CodedValidationException::withCodes(['password' => ['max', 'This password is too long.']]);
        }

        $this->accounts->changeOwnPassword($user, $data['password'], $user->currentAccessToken()->getKey());

        return response()->noContent();
    }

    /** GET /me/sessions: this device first, then the most recently used. */
    public function sessions(Request $request): JsonResponse
    {
        $current = $request->user()->currentAccessToken()->getKey();
        $sessions = $request->user()->tokens()->get()
            ->reject(fn (PersonalAccessToken $token) => $this->limit->ended($token))
            ->map(fn (PersonalAccessToken $token) => [
                'id' => $token->id,
                'device' => $token->name,
                'is_current' => $token->id === $current,
                'signed_in_at' => $token->created_at->toIso8601String(),
                'last_used_at' => ($token->last_used_at ?? $token->created_at)->toIso8601String(),
            ])
            ->sortByDesc(fn (array $s) => [$s['is_current'], $s['last_used_at'], $s['id']])
            ->values();

        return response()->json(['data' => $sessions]);
    }

    /** DELETE /me/sessions/{session}: sign out one other device. */
    public function destroySession(Request $request, string $session): Response
    {
        $user = $request->user();
        $token = $user->tokens()->findOrFail($session);
        if ($token->getKey() === $user->currentAccessToken()->getKey()) {
            abort(409, 'This is the device you are using. Sign out instead.');
        }
        $token->delete();
        $this->audit->record('user.sessions_revoked', $user, null, ['count' => 1]);

        return response()->noContent();
    }

    /** DELETE /me/sessions: sign out every device except this one. */
    public function destroyOtherSessions(Request $request): Response
    {
        $user = $request->user();
        $count = $user->tokens()->whereKeyNot($user->currentAccessToken()->getKey())->delete();
        if ($count > 0) {
            $this->audit->record('user.sessions_revoked', $user, null, ['count' => $count]);
        }

        return response()->noContent();
    }
}
