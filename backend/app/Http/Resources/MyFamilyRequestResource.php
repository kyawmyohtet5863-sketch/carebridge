<?php

namespace App\Http\Resources;

use App\Models\FamilyRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A request as the family sees it.
 *
 * @mixin FamilyRequest
 */
class MyFamilyRequestResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->public_id,
            'student' => ['id' => $this->student->public_id, 'name' => $this->student->name],
            'type' => $this->type->value,
            'topic' => $this->topic->value,
            'related_on' => $this->related_on?->toDateString(),
            'details' => $this->details,
            'status' => $this->status->value,
            'submitted_at' => $this->created_at->toIso8601String(),
            'owner' => $this->owner?->name,
            'outcome' => $this->outcome?->value,
            'response' => $this->response,
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            // Answered since the guardian last looked at their requests (index only).
            'is_new' => (bool) $this->resource->getAttribute('is_new'),
        ];
    }
}
