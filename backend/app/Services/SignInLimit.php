<?php

namespace App\Services;

use App\Models\User;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Ends a sign-in that was not used for a while, or that is too old
 * (config/sign_in.php). Checked on every request (AppServiceProvider), so it
 * does not depend on a scheduled job or on what the client does.
 */
class SignInLimit
{
    public function ended(PersonalAccessToken $token): bool
    {
        $limits = $this->limits($token);
        $lastUsed = $token->last_used_at ?? $token->created_at;

        return $lastUsed->copy()->addMinutes($limits['idle'])->isPast()
            || $token->created_at->copy()->addMinutes($limits['max'])->isPast();
    }

    /** Minutes without use after which this sign-in ends, for the client to close an open page in time. */
    public function idleMinutes(PersonalAccessToken $token): int
    {
        return $this->limits($token)['idle'];
    }

    /** Removes the account's sign-ins that have already ended. */
    public function forgetEnded(User $user): void
    {
        $ended = $user->tokens()->get()->filter(fn (PersonalAccessToken $token) => $this->ended($token));
        if ($ended->isNotEmpty()) {
            $user->tokens()->whereKey($ended->modelKeys())->delete();
        }
    }

    /** @return array{idle: int, max: int} */
    private function limits(PersonalAccessToken $token): array
    {
        return config($token->remembered ? 'sign_in.remembered' : 'sign_in.shared');
    }
}
