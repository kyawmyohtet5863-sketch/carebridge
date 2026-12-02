<?php

namespace App\Http\Resources;

use App\Models\Teacher;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A teacher is identified by their account's public UUID.
 *
 * @mixin Teacher
 */
class TeacherResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->user->public_id,
            'name' => $this->user->name,
            'email' => $this->user->email,
            'staff_number' => $this->staff_number,
            'is_active' => $this->user->is_active,
        ];
    }
}
