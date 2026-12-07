<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Creates and updates login accounts. Administrators set the first password;
 * users change it themselves on their account page.
 */
class AccountService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{name: string, email: string, password: string}  $data
     */
    public function create(UserRole $role, array $data): User
    {
        return User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
            'role' => $role,
        ]);
    }

    /**
     * Applies only the keys present in $data (name, email, password, is_active).
     *
     * @param  array<string, mixed>  $data
     */
    public function update(User $user, array $data): void
    {
        $user->fill(array_intersect_key($data, array_flip(['name', 'email', 'is_active'])));

        if (! empty($data['password'])) {
            $user->password = $data['password'];
        }

        $passwordChanged = $user->isDirty('password');
        $deactivated = $user->isDirty('is_active') && ! $user->is_active;

        $user->save();

        // Sign the user out everywhere when the account is switched off or the
        // password is reset by an administrator.
        if ($deactivated || $passwordChanged) {
            $user->tokens()->delete();
        }
    }

    /** The user's own change: every device is signed out except the one they are using. */
    public function changeOwnPassword(User $user, string $password, int $currentTokenId): void
    {
        DB::transaction(function () use ($user, $password, $currentTokenId) {
            $user->password = $password;
            $user->save();
            $user->tokens()->whereKeyNot($currentTokenId)->delete();
            $this->audit->record('user.password_changed', $user);
        });
    }
}
