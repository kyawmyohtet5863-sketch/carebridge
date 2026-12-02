<?php

use App\Http\Controllers\Api\V1\AuthController;
use Illuminate\Support\Facades\Route;

/*
| CareBridge REST API, version 1. All routes are prefixed with /api/v1.
| See docs/API_CONVENTIONS.md.
*/

Route::prefix('v1')->group(function () {
    // Public. Rate limited to slow down password guessing.
    Route::post('auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:10,1');

    // Everything below requires a valid bearer token.
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
    });
});
