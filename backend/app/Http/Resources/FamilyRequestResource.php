<?php

namespace App\Http\Resources;

use App\Models\FamilyRequest;
use Illuminate\Http\Request;

/**
 * A request as the school sees it: the family's view, with the student's
 * class, who asked, and how it can be resolved.
 *
 * @mixin FamilyRequest
 */
class FamilyRequestResource extends MyFamilyRequestResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $section = $this->student->latestEnrollment?->section;

        return [
            ...parent::toArray($request),
            'student' => [
                'id' => $this->student->public_id,
                'student_number' => $this->student->student_number,
                'name' => $this->student->name,
                'section' => $section ? new SectionResource($section) : null,
            ],
            'guardian' => ['name' => $this->guardian->user->name],
            'is_mine' => $this->owner_id !== null && $this->owner_id === $request->user()->id,
            'outcomes' => array_column($this->type->outcomes(), 'value'),
        ];
    }
}
