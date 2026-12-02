<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /students/{student}/guardians: link a guardian account to a student. */
class GuardianLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route middleware already restricts this to administrators.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // The guardian's public account id (UUID). Must be a guardian, not a teacher or admin.
            'guardian_id' => [
                'required', 'uuid',
                Rule::exists('users', 'public_id')->where('role', UserRole::Guardian->value),
            ],
            'relationship' => ['sometimes', 'nullable', 'string', 'max:50'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['guardian_id.exists' => 'The selected guardian does not exist.'];
    }
}
