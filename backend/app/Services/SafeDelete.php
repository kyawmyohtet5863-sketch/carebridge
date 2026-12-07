<?php

namespace App\Services;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Deletes an account or student only while nothing refers to it. The foreign
 * keys decide, so a new kind of record is protected without listing it here.
 */
class SafeDelete
{
    /** Runs in a transaction. Answers 409 with $message, and changes nothing, when other records need this one. */
    public static function run(callable $delete, string $message): void
    {
        try {
            DB::transaction($delete);
        } catch (QueryException $e) {
            // Foreign key violation: 23503 on PostgreSQL, 23000 on SQLite.
            if (in_array((string) $e->getCode(), ['23503', '23000'], true)) {
                abort(409, $message);
            }
            throw $e;
        }
    }
}
