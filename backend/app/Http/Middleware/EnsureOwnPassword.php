<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Someone signed in with a first or temporary password an administrator has seen must
 * choose their own before anything else, so that nobody else can act or read
 * as them. Must run after `auth:sanctum`. The few routes needed for that
 * (own account, language, password, signing out) are exempt in routes/api.php.
 */
class EnsureOwnPassword
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->must_change_password) {
            return response()->json([
                'message' => 'Choose your own password first.',
                'code' => 'password_change_required',
            ], 403);
        }

        return $next($request);
    }
}
