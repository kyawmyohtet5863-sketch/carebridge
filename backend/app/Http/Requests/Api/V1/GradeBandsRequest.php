<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * PUT /exam-periods/{id}/grade-bands
 * { bands: [{ grade, min_percent, meaning? }] }, in any order; an empty list
 * removes the grades. GradeBands checks that every mark gets one.
 */
class GradeBandsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route middleware restricts this to settings.academic.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'bands' => ['present', 'array', 'max:15'],
            'bands.*.grade' => ['required', 'string', 'max:10', 'distinct:ignore_case'],
            'bands.*.min_percent' => ['required', 'numeric', 'between:0,100', 'decimal:0,2', 'distinct'],
            'bands.*.meaning' => ['sometimes', 'nullable', 'string', 'max:60'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'bands.*.grade.required' => 'Name this grade.',
            'bands.*.grade.distinct' => 'Each grade can be used once.',
            'bands.*.min_percent.required' => 'Say from which percentage this grade is given.',
            'bands.*.min_percent.distinct' => 'Two grades cannot start at the same percentage.',
        ];
    }
}
