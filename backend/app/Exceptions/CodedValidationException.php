<?php

namespace App\Exceptions;

use Illuminate\Validation\ValidationException;

/**
 * A validation failure decided in code rather than by a validation rule,
 * with a stable error code per field so clients can show it in their own
 * language (planning report v1.1, section 7). Rule failures get their codes
 * from the rule names automatically (bootstrap/app.php).
 *
 *     throw CodedValidationException::withCodes([
 *         'email' => ['auth.failed', 'These credentials do not match our records.'],
 *     ]);
 */
class CodedValidationException extends ValidationException
{
    /** @var array<string, list<string>> */
    public array $codes = [];

    /**
     * @param  array<string, array{0: string, 1: string}>  $fields  field => [code, English message]
     */
    public static function withCodes(array $fields): self
    {
        $exception = self::withMessages(array_map(fn (array $pair) => [$pair[1]], $fields));
        $exception->codes = array_map(fn (array $pair) => [$pair[0]], $fields);

        return $exception;
    }
}
