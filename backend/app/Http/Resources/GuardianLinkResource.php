<?php

namespace App\Http\Resources;

use App\Models\GuardianLink;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One guardian-student link with its verification and, if ended, why.
 * For verifiers only.
 *
 * @mixin GuardianLink
 */
class GuardianLinkResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'state' => $this->state(),
            'guardian' => [
                'id' => $this->guardian->user->public_id,
                'name' => $this->guardian->user->name,
                'email' => $this->guardian->user->email,
                'phone' => $this->guardian->phone,
            ],
            'relationship' => $this->relationship,
            'verification_method' => $this->verification_method?->value,
            'verification_method_label' => $this->verification_method?->label(),
            'verification_reason' => $this->verification_reason,
            'verified_by' => $this->verifier?->name,
            'verified_at' => $this->verified_at?->toIso8601String(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'revoked_at' => $this->revoked_at?->toIso8601String(),
            'revoked_by' => $this->revoker?->name,
            'revoke_reason' => $this->revoke_reason,
        ];
    }
}
