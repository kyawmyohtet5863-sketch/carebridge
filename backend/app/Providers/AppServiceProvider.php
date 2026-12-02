<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // A token only works while its user is active. Deactivating an account
        // also deletes its tokens (AccountService), but this check makes sure a
        // missed token can never outlive the account.
        Sanctum::authenticateAccessTokensUsing(
            fn ($token, bool $isValid) => $isValid
                && $token->tokenable instanceof User
                && $token->tokenable->is_active,
        );
    }
}
