<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * POST /monthly-reports/{report}/reopen { reason }
 *
 * The reason is kept with the corrected version when it is published, and
 * families see it, so it should say what was wrong in plain words.
 */
class ReopenReportRequest extends FormRequest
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
            'reason.required' => 'Explain what needs to be corrected. Families will see this reason.',
        ];
    }
}
