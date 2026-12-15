<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Section;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SectionRequest extends FormRequest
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
        /** @var Section|null $section */
        $section = $this->route('section');

        return [
            'class_id' => ['required', 'integer', 'exists:classes,id'],
            'academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'name' => [
                'required', 'string', 'max:20',
                // A class can have only one "Section A" per academic year.
                Rule::unique('sections', 'name')
                    ->where('class_id', $this->integer('class_id'))
                    ->where('academic_year_id', $this->integer('academic_year_id'))
                    ->ignore($section),
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.unique' => 'This class already has a section with this name in the selected academic year.',
        ];
    }
}
