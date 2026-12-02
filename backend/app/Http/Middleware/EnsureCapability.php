<?php

namespace App\Http\Middleware;

use App\Enums\Capability;
use App\Services\AccessService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route middleware for school-wide actions: `capability:settings.academic`.
 * Section-scoped checks happen in controllers and services, where the section
 * is known.
 */
class EnsureCapability
{
    public function __construct(private readonly AccessService $access) {}

    public function handle(Request $request, Closure $next, string $capability): Response
    {
        $this->access->authorize($request->user(), Capability::from($capability));

        return $next($request);
    }
}
