<?php

namespace App\Http\Resources;

use App\Models\TeacherAssignment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin TeacherAssignment */
class TeacherAssignmentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'is_active' => $this->is_active,
            'teacher' => $this->whenLoaded('teacher', fn () => [
                'id' => $this->teacher->user->public_id,
                'name' => $this->teacher->user->name,
            ]),
            'section' => new SectionResource($this->whenLoaded('section')),
            'subject' => new SubjectResource($this->whenLoaded('subject')),
            // Present when the section was loaded with withCount('enrollments').
            'student_count' => $this->whenLoaded('section', fn () => $this->section->enrollments_count ?? null),
        ];
    }
}
