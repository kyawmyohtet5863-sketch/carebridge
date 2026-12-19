<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Locale;
use App\Enums\Theme;
use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\SignInLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function __construct(private readonly SignInLimit $limit) {}

    /**
     * POST /api/v1/auth/login
     * Exchange email and password for a Sanctum bearer token. `remember` is
     * for the person's own device; without it the sign-in ends sooner.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->string('email'))->first();

        // One generic message for every failure, so the response does not reveal
        // which emails have accounts.
        if (! $user || ! $user->is_active || ! Hash::check($request->string('password'), $user->password)) {
            throw CodedValidationException::withCodes([
                'email' => ['auth.failed', 'These credentials do not match our records.'],
            ]);
        }

        $this->limit->forgetEnded($user);
        $token = $user->createToken($request->input('device_name', 'web'));
        $token->accessToken->forceFill(['remembered' => $request->boolean('remember')])->save();

        return response()->json([
            'data' => [
                'token' => $token->plainTextToken,
                'user' => new UserResource($user),
            ],
            'session' => $this->session($token->accessToken),
        ]);
    }

    /**
     * POST /api/v1/auth/logout
     * Revoke only the token used for this request (other devices stay signed in).
     */
    public function logout(Request $request): Response
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    /**
     * GET /api/v1/me
     */
    public function me(Request $request): UserResource
    {
        return (new UserResource($request->user()))
            ->additional(['session' => $this->session($request->user()->currentAccessToken())]);
    }

    /**
     * Only a bearer token has a time limit; Sanctum::actingAs in tests gives none.
     *
     * @return array{idle_minutes: int}|null
     */
    private function session(mixed $token): ?array
    {
        return $token instanceof PersonalAccessToken
            ? ['idle_minutes' => $this->limit->idleMinutes($token)]
            : null;
    }

    /**
     * PATCH /api/v1/me { locale?: "en" | "my" | null, theme?: "light" | "dark" | null }
     * The account's own display language (null follows the school default) and
     * light or dark choice (null follows the device). What is not sent stays.
     * Personal preferences: they never change what the account may do.
     */
    public function updateMe(Request $request): UserResource
    {
        $data = $request->validate([
            'locale' => ['sometimes', 'nullable', Rule::in(Locale::values())],
            'theme' => ['sometimes', 'nullable', Rule::in(array_column(Theme::cases(), 'value'))],
        ]);

        $user = $request->user();
        $user->forceFill($data)->save();

        return new UserResource($user);
    }
}
