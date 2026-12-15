<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** POST /my/link-requests: a guardian asks to be linked to a child. */
class SubmitLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route middleware restricts this to guardians.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'student_number' => ['required', 'string', 'max:50'],
            'student_name' => ['required', 'string', 'max:150'],
            'date_of_birth' => ['sometimes', 'nullable', 'date', 'before:today'],
            'relationship' => ['required', 'string', 'max:50'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'student_number.required' => "Enter your child's student number from a school letter or report.",
            'relationship.required' => 'Tell the school how you are related to the child.',
        ];
    }
}
