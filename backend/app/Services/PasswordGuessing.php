<?php

namespace App\Services;

use App\Exceptions\CodedValidationException;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Slows down password guessing against one account.
 *
 * The route's own limit (10 tries a minute) counts per internet address, so
 * someone using many addresses could keep guessing one person's password.
 * This counts wrong passwords per account as well: 5 from one address, or 20
 * from anywhere, within 15 minutes. Then that account refuses every password,
 * also the right one, until the 15 minutes are over.
 *
 * Unknown emails are counted the same way, so the answer never shows which
 * emails have an account.
 */
class PasswordGuessing
{
    public const FROM_ONE_ADDRESS = 5;

    public const FROM_ANYWHERE = 20;

    public const WINDOW_SECONDS = 15 * 60;

    /** Refuse before the password is checked, so a blocked account cannot be guessed. */
    public function ensureAllowed(string $email, ?string $ip): void
    {
        if (RateLimiter::tooManyAttempts($this->accountKey($email), self::FROM_ANYWHERE)
            || RateLimiter::tooManyAttempts($this->addressKey($email, $ip), self::FROM_ONE_ADDRESS)) {
            throw CodedValidationException::withCodes([
                'email' => ['auth.locked', 'Too many wrong passwords for this account. Please wait 15 minutes and try again. If you forgot your password, ask the school office for a new one.'],
            ]);
        }
    }

    public function failed(string $email, ?string $ip): void
    {
        RateLimiter::hit($this->accountKey($email), self::WINDOW_SECONDS);
        RateLimiter::hit($this->addressKey($email, $ip), self::WINDOW_SECONDS);
    }

    /** The right password from this address: its own wrong tries are forgiven. */
    public function succeeded(string $email, ?string $ip): void
    {
        RateLimiter::clear($this->addressKey($email, $ip));
    }

    /**
     * The school set a new password: guesses from elsewhere no longer block it.
     * Wrong tries from the person's own address still count for 15 minutes.
     */
    public function forget(string $email): void
    {
        RateLimiter::clear($this->accountKey($email));
    }

    private function accountKey(string $email): string
    {
        return 'sign-in:'.hash('sha256', $this->normalise($email));
    }

    private function addressKey(string $email, ?string $ip): string
    {
        return 'sign-in:'.hash('sha256', $this->normalise($email).'|'.$ip);
    }

    private function normalise(string $email): string
    {
        return mb_strtolower(trim($email));
    }
}
