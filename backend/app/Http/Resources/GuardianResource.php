<?php

namespace App\Http\Resources;

use App\Models\Guardian;
use App\Models\Student;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A guardian is identified by their account's public UUID.
 *
 * @mixin Guardian
 */
class GuardianResource extends JsonResource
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
            'phone' => $this->phone,
            'is_active' => $this->user->is_active,
            'students' => $this->whenLoaded('students', fn () => $this->students->map(fn (Student $student) => [
                'id' => $student->public_id,
                'student_number' => $student->student_number,
                'name' => $student->name,
                'relationship' => $student->pivot->relationship,
            ])),
        ];
    }
}
