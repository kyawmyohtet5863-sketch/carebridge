<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * The PDF service could not make the file (not running, too slow, or an
 * error). The report itself is fine: the reader can still open it on screen.
 */
class PdfUnavailableException extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json([
            'message' => 'The PDF could not be created right now. Please try again later, or print the report from the screen.',
            'code' => 'pdf_unavailable',
        ], 503);
    }
}
