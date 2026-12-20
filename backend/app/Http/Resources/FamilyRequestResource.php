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
     * Teachers the request can be handed to: set for an administrator's
     * detail view only.
     *
     * @var list<array{id: string, name: string}>|null
     */
    public ?array $teachers = null;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $section = $this->student->currentEnrollment?->section;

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
            'owner_is_teacher' => $this->owner?->role?->value === 'teacher',
            'teachers' => $this->when($this->teachers !== null, fn () => $this->teachers),
        ];
    }
}
