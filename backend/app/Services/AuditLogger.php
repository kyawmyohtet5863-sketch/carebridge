<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

/**
 * Writes one row to audit_logs for every critical change (docs/DATABASE.md:
 * "Critical changes record the responsible user and timestamps").
 */
class AuditLogger
{
    /**
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>|null  $new
     */
    public function record(string $action, Model $subject, ?array $old = null, ?array $new = null): void
    {
        // Look up the current request each time: Laravel reuses controller (and
        // injected service) instances, so a request captured in the
        // constructor could belong to an earlier request.
        $request = app(Request::class);

        AuditLog::create([
            'user_id' => $request->user()?->id,
            'action' => $action,
            'auditable_type' => $subject->getMorphClass(),
            'auditable_id' => $subject->getKey(),
            'old_values' => $old,
            'new_values' => $new,
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
        ]);
    }

    public function created(string $type, Model $subject): void
    {
        $this->record("{$type}.created", $subject, null, $this->clean($subject->getAttributes()));
    }

    /**
     * Call after save(); records only the fields that actually changed.
     * `$action` names workflow steps, for example "monthly_report.published".
     */
    public function updated(string $type, Model $subject, string $action = 'updated'): void
    {
        $changes = $this->clean($subject->getChanges());
        if ($changes === []) {
            return;
        }

        $old = array_intersect_key($subject->getPrevious(), $changes);
        $this->record("{$type}.{$action}", $subject, $old, $changes);
    }

    public function deleted(string $type, Model $subject): void
    {
        $this->record("{$type}.deleted", $subject, $this->clean($subject->getAttributes()), null);
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function clean(array $attributes): array
    {
        unset($attributes['created_at'], $attributes['updated_at'], $attributes['password'], $attributes['remember_token']);

        return $attributes;
    }
}
