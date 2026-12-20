<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Creates and updates login accounts. Administrators set the first password
 * and can replace a forgotten one with a temporary password; users change it
 * themselves on their account page.
 */
class AccountService
{
    /** Easy to read aloud and to type on a phone: lower case, without i, l, o, 0 and 1. */
    private const READABLE = 'abcdefghjkmnpqrstuvwxyz23456789';

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly PasswordGuessing $guessing,
    ) {}

    /**
     * The administrator knows the first password, so the person must choose
     * their own when they first sign in (EnsureOwnPassword).
     *
     * @param  array{name: string, email: string, password: string}  $data
     */
    public function create(UserRole $role, array $data): User
    {
        $user = new User([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
            'role' => $role,
        ]);
        $user->must_change_password = true;
        $user->save();

        return $user;
    }

    /**
     * Applies only the keys present in $data (name, email, is_active).
     *
     * @param  array<string, mixed>  $data
     */
    public function update(User $user, array $data): void
    {
        $user->fill(array_intersect_key($data, array_flip(['name', 'email', 'is_active'])));

        $deactivated = $user->isDirty('is_active') && ! $user->is_active;

        $user->save();

        // Sign the user out everywhere when the account is switched off.
        if ($deactivated) {
            $user->tokens()->delete();
        }
    }

    /**
     * Replaces a forgotten password with a temporary one and returns it, the
     * only time it can be read. Every device is signed out, and the person
     * must choose their own password at the next sign-in (EnsureOwnPassword).
     */
    public function resetPassword(User $user, string $reason): string
    {
        $password = $this->temporaryPassword();

        DB::transaction(function () use ($user, $password, $reason) {
            $user->password = $password;
            $user->must_change_password = true;
            $user->save();
            $user->tokens()->delete();
            $this->audit->record('user.password_reset', $user, null, ['reason' => $reason]);
        });
        $this->guessing->forget($user->email);

        return $password;
    }

    /** For example "kqmt-7w3x-9phd". */
    public function temporaryPassword(): string
    {
        return implode('-', array_map(fn () => $this->readable(4), range(1, 3)));
    }

    private function readable(int $length): string
    {
        return implode('', array_map(fn () => self::READABLE[random_int(0, strlen(self::READABLE) - 1)], range(1, $length)));
    }

    /** The user's own change: every device is signed out except the one they are using. */
    public function changeOwnPassword(User $user, string $password, int $currentTokenId): void
    {
        DB::transaction(function () use ($user, $password, $currentTokenId) {
            $user->password = $password;
            $user->must_change_password = false;
            $user->save();
            $user->tokens()->whereKeyNot($currentTokenId)->delete();
            $this->audit->record('user.password_changed', $user);
        });
    }
}
