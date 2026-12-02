<?php

namespace App\Http\Resources;

use App\Models\AccessGrant;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin AccessGrant */
class AccessGrantResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'capability' => $this->capability->value,
            'capability_label' => $this->capability->label(),
            // null means the whole school.
            'section' => $this->section ? new SectionResource($this->section) : null,
            'reason' => $this->reason,
            'expires_at' => $this->expires_at?->toIso8601String(),
            'granted_by' => $this->grantor?->name,
            'granted_at' => $this->created_at->toIso8601String(),
            'revoked_at' => $this->revoked_at?->toIso8601String(),
            'revoked_by' => $this->revoker?->name,
            'revoke_reason' => $this->revoke_reason,
            'active' => $this->isActive(),
        ];
    }
}
