<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\VerificationMethod;
use App\Http\Requests\Concerns\ReadsSchoolTime;
use App\Models\LinkRequest;
use App\Services\GuardianLinkService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /link-requests/{id}/approve */
class ApproveLinkRequest extends FormRequest
{
    use ReadsSchoolTime;

    /**
     * Checked before validation. GuardianLinkService checks again, including
     * for a student the verifier chooses.
     */
    public function authorize(): bool
    {
        $linkRequest = $this->route('link_request');

        return $linkRequest instanceof LinkRequest
            && app(GuardianLinkService::class)->canVerify($this->user(), $linkRequest->student);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // Only when the verifier corrects which student the request is about.
            'student_id' => ['sometimes', 'nullable', 'uuid'],
            'verification_method' => ['required', Rule::in(VerificationMethod::selectableValues())],
            'evidence_note' => ['sometimes', 'nullable', 'string', 'max:500'],
            'reason' => ['required', 'string', 'max:500'],
            'relationship' => ['sometimes', 'nullable', 'string', 'max:50'],
            'expires_at' => ['sometimes', 'nullable', 'date', 'after:now'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'verification_method.required' => 'Record how the relationship was checked.',
            'reason.required' => 'Record why this guardian should see the student.',
        ];
    }
}
