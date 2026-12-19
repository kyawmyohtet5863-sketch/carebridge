<?php

namespace App\Providers;

use App\Models\User;
use App\Services\SchoolClock;
use App\Services\SignInLimit;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // One per request, so the school's timezone is read once.
        $this->app->scoped(SchoolClock::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // A token only works while its user is active. Deactivating an account
        // also deletes its tokens (AccountService), but this check makes sure a
        // missed token can never outlive the account. A sign-in also ends by
        // itself after a while (SignInLimit).
        Sanctum::authenticateAccessTokensUsing(
            fn ($token, bool $isValid) => $isValid
                && $token->tokenable instanceof User
                && $token->tokenable->is_active
                && ! app(SignInLimit::class)->ended($token),
        );

        // Records addressed by UUID: anything else is a 404, never a database
        // error (PostgreSQL rejects malformed values for uuid columns).
        Route::pattern('student', '[0-9a-fA-F-]{36}');
        Route::pattern('teacher', '[0-9a-fA-F-]{36}');
        Route::pattern('guardian', '[0-9a-fA-F-]{36}');
        Route::pattern('report', '[0-9a-fA-F-]{36}');
        Route::pattern('account', '[0-9a-fA-F-]{36}');
        Route::pattern('main_admin', '[0-9a-fA-F-]{36}');
        Route::pattern('sub_admin', '[0-9a-fA-F-]{36}');
        Route::pattern('link_request', '[0-9a-fA-F-]{36}');
        Route::pattern('entry', '[0-9a-fA-F-]{36}');
        Route::pattern('goal', '[0-9a-fA-F-]{36}');
        Route::pattern('family_request', '[0-9a-fA-F-]{36}');
        Route::pattern('access_grant', '[0-9]+');
        Route::pattern('session', '[0-9]{1,18}'); // Fits a bigint, so never a database error.
    }
}
