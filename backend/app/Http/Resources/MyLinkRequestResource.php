<?php

namespace App\Http\Resources;

use App\Enums\LinkRequestStatus;
use App\Models\LinkRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A link request as the guardian sees it: only what they typed and the
 * status. Never which student matched, the evidence, or the school's reason.
 *
 * @mixin LinkRequest
 */
class MyLinkRequestResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->public_id,
            'status' => $this->status->value,
            'student_number' => $this->claimed_student_number,
            'student_name' => $this->claimed_student_name,
            'date_of_birth' => $this->claimed_date_of_birth?->toDateString(),
            'relationship' => $this->relationship,
            'note' => $this->guardian_note,
            'submitted_at' => $this->created_at->toIso8601String(),
            'decided_at' => $this->decided_at?->toIso8601String(),
            'message' => match ($this->status) {
                LinkRequestStatus::Pending => 'The school is checking this request. The child appears in your list once it is approved.',
                LinkRequestStatus::Approved => 'Approved. The child is now in your list.',
                LinkRequestStatus::Rejected => 'The school could not confirm this request. Please contact the school office.',
                LinkRequestStatus::Withdrawn => 'You withdrew this request.',
            },
        ];
    }
}
