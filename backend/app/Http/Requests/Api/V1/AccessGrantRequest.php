<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\Capability;
use App\Http\Requests\Concerns\ReadsSchoolTime;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * POST /sub-admins/{id}/grants
 * { capability, section_id (null = whole school), expires_at?, reason }
 * The reason is required: every change of access must be explained.
 */
class AccessGrantRequest extends FormRequest
{
    use ReadsSchoolTime;

    public function authorize(): bool
    {
        return true; // Route middleware restricts this to the Main Admin.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'capability' => ['required', Rule::enum(Capability::class)],
            'section_id' => ['present', 'nullable', 'integer', 'exists:sections,id'],
            'expires_at' => ['sometimes', 'nullable', 'date', 'after:now'],
            'reason' => ['required', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'capability.enum' => 'Choose an access type from the list.',
            'section_id.present' => 'Choose a section, or the whole school.',
            'expires_at.after' => 'The end date must be in the future.',
            'reason.required' => 'Record why this access is being given.',
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator) {
            $capability = Capability::tryFrom((string) $this->input('capability'));
            if ($capability?->isSchoolWideOnly() && $this->input('section_id') !== null) {
                $validator->errors()->add('section_id', "\"{$capability->label()}\" can only be given for the whole school.");
            }
        }];
    }
}
