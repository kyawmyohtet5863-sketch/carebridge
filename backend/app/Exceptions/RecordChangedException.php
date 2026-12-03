<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * Someone saved some of these records after this client loaded them
 * (planning report v1.1, section 5: "A concurrent change produces a conflict
 * requiring review, not silent overwrite"). Nothing was saved.
 *
 * 409 with code `record_changed` and, per changed student, what is saved now
 * and its new version, so the client can show both and let the user decide.
 */
class RecordChangedException extends RuntimeException
{
    /**
     * @param  list<array{student_id: string, name: string, current: array<string, mixed>|null, version: string|null, changed_by: string|null, changed_at: string|null}>  $conflicts
     */
    public function __construct(public readonly array $conflicts)
    {
        parent::__construct('Someone else changed some of these records after you opened them. Review the changes, then save again.');
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'code' => 'record_changed',
            'conflicts' => $this->conflicts,
        ], 409);
    }
}
