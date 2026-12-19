<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** The branding draft is not the one this client loaded. Nothing was saved or published. */
class BrandingChangedException extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json([
            'message' => 'Someone else changed this draft after you opened it. Reload the page to see their changes.',
            'code' => 'branding_changed',
        ], 409);
    }
}
