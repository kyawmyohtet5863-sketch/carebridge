<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST creates an assignment (teacher + section + subject).
 * PATCH may only switch it on or off: to change who teaches what, create a new
 * assignment, so the history of who was responsible stays clear.
 */
class TeacherAssignmentRequest extends FormRequest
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
        if (! $this->isMethod('POST')) {
            return ['is_active' => ['required', 'boolean']];
        }

        return [
            // The teacher's public account id (UUID). Must be a teacher account.
            'teacher_id' => [
                'required', 'uuid',
                Rule::exists('users', 'public_id')->where('role', UserRole::Teacher->value),
            ],
            'section_id' => ['required', 'integer', 'exists:sections,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['teacher_id.exists' => 'The selected teacher does not exist.'];
    }
}
