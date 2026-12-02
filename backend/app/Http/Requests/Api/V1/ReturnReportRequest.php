<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** POST /monthly-reports/{report}/return { reason } */
class ReturnReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route middleware restricts this to administrators.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.required' => 'Explain what the teacher needs to correct.',
        ];
    }
}
