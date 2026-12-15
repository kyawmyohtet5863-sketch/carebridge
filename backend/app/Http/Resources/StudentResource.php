<?php

namespace App\Http\Resources;

use App\Models\Guardian;
use App\Models\Student;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Student */
class StudentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->public_id,
            'student_number' => $this->student_number,
            'name' => $this->name,
            'date_of_birth' => $this->date_of_birth?->toDateString(),
            'is_active' => $this->is_active,
            // Section in the most recent academic year, or null if not enrolled.
            'section' => $this->whenLoaded(
                'latestEnrollment',
                fn () => $this->latestEnrollment ? new SectionResource($this->latestEnrollment->section) : null,
            ),
            'guardians' => $this->whenLoaded('guardians', fn () => $this->guardians->map(fn (Guardian $guardian) => [
                'id' => $guardian->user->public_id,
                'name' => $guardian->user->name,
                'email' => $guardian->user->email,
                'phone' => $guardian->phone,
                'relationship' => $guardian->pivot->relationship,
            ])),
        ];
    }
}
