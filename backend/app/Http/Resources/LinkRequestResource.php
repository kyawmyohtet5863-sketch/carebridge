<?php

namespace App\Http\Resources;

use App\Models\LinkRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A link request as verifiers see it: what the guardian claimed next to the
 * school's record, so they can compare. Never sent to guardians.
 *
 * @mixin LinkRequest
 */
class LinkRequestResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $student = $this->student;

        return [
            'id' => $this->public_id,
            'status' => $this->status->value,
            'submitted_at' => $this->created_at->toIso8601String(),
            'guardian' => [
                'id' => $this->guardian->user->public_id,
                'name' => $this->guardian->user->name,
                'email' => $this->guardian->user->email,
                'phone' => $this->guardian->phone,
                'is_active' => $this->guardian->user->is_active,
            ],
            'claim' => [
                'student_number' => $this->claimed_student_number,
                'student_name' => $this->claimed_student_name,
                'date_of_birth' => $this->claimed_date_of_birth?->toDateString(),
                'relationship' => $this->relationship,
                'note' => $this->guardian_note,
            ],
            // The student whose number matched, or null: then a school-wide
            // verifier must choose the student (or reject).
            'student' => $student ? [
                'id' => $student->public_id,
                'student_number' => $student->student_number,
                'name' => $student->name,
                'date_of_birth' => $student->date_of_birth?->toDateString(),
                'section' => $student->currentEnrollment ? new SectionResource($student->currentEnrollment->section) : null,
            ] : null,
            // Hints only. A match is not proof of the relationship.
            'checks' => [
                'name_matches' => $student ? self::sameName($student->name, $this->claimed_student_name) : null,
                'date_of_birth_matches' => $student && $this->claimed_date_of_birth && $student->date_of_birth
                    ? $student->date_of_birth->isSameDay($this->claimed_date_of_birth)
                    : null,
            ],
            'decision' => $this->decided_by === null ? null : [
                'by' => $this->decider?->name,
                'at' => $this->decided_at?->toIso8601String(),
                'verification_method' => $this->verification_method?->value,
                'verification_method_label' => $this->verification_method?->label(),
                'evidence_note' => $this->evidence_note,
                'reason' => $this->decision_reason,
            ],
        ];
    }

    private static function sameName(string $a, string $b): bool
    {
        $normalize = fn (string $s) => preg_replace('/\s+/u', ' ', mb_strtolower(trim($s)));

        return $normalize($a) === $normalize($b);
    }
}
