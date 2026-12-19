<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Student;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST creates a student; PUT/PATCH updates only the fields sent.
 * `section_id` enrolls the student in that section for the section's academic year.
 */
class StudentRequest extends FormRequest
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
        /** @var Student|null $student */
        $student = $this->route('student');
        $required = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            'student_number' => [$required, 'string', 'max:30', Rule::unique('students', 'student_number')->ignore($student)],
            'name' => [$required, 'string', 'max:150'],
            'date_of_birth' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'before:today'],
            'is_active' => ['sometimes', 'boolean'],
            'section_id' => ['sometimes', 'nullable', 'integer', 'exists:sections,id'],
        ];
    }
}
