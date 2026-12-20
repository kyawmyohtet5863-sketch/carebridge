<?php

use App\Exceptions\CodedValidationException;
use App\Http\Middleware\EnsureCapability;
use App\Http\Middleware\EnsureOwnPassword;
use App\Http\Middleware\EnsureUserHasRole;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(SecurityHeaders::class);
        $middleware->alias([
            'role' => EnsureUserHasRole::class,
            'capability' => EnsureCapability::class,
            'own_password' => EnsureOwnPassword::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Stable error codes (planning report v1.1, section 7): clients show
        // errors in the user's language from `code` and `error_codes`; `message`
        // stays as English fallback text.
        $exceptions->respond(function (Response $response, Throwable $e) {
            if (! $response instanceof JsonResponse || $response->isSuccessful()) {
                return $response;
            }

            $payload = $response->getData(true);
            if (! is_array($payload)) {
                return $response;
            }

            // An exception may give its own, more specific code (e.g. record_changed).
            $payload['code'] = $payload['code'] ?? match (true) {
                $response->getStatusCode() === 400 => 'bad_request',
                $response->getStatusCode() === 401 => 'unauthenticated',
                $response->getStatusCode() === 403 => 'forbidden',
                $response->getStatusCode() === 404 => 'not_found',
                $response->getStatusCode() === 405 => 'method_not_allowed',
                $response->getStatusCode() === 409 => 'conflict',
                $response->getStatusCode() === 422 => 'validation_failed',
                $response->getStatusCode() === 429 => 'too_many_requests',
                default => 'server_error',
            };

            if ($e instanceof ValidationException) {
                // field => ['required', 'max', ...] from the failed rules, or
                // the codes given by CodedValidationException.
                // Rule objects and closures have no stable name: "invalid".
                $failed = $e instanceof CodedValidationException ? [] : $e->validator->failed();
                $payload['error_codes'] = [];
                foreach (array_keys($e->errors()) as $field) {
                    $codes = $e instanceof CodedValidationException
                        ? ($e->codes[$field] ?? [])
                        : array_map(
                            fn (string $rule) => class_exists($rule) ? 'invalid' : Str::snake($rule),
                            array_keys($failed[$field] ?? []),
                        );
                    $payload['error_codes'][$field] = $codes === [] ? ['invalid'] : array_values(array_unique($codes));
                }
            }

            return $response->setData($payload);
        });
    })->create();
