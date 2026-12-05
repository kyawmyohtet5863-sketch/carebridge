<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * POST /portfolio/entries/{entry}/share { audience: [user ids], student_agreed: true }
 *
 * The author chooses who sees the entry and confirms the student agreed to
 * share it with them (planning report v1.1, section 5). The agreement is a
 * product safeguard, asked every time the audience is set.
 */
class SharePortfolioEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // PortfolioController checks the author.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'audience' => ['required', 'array', 'min:1', 'max:50'],
            'audience.*' => ['string', 'uuid', 'distinct'],
            'student_agreed' => ['accepted'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'audience.required' => 'Choose at least one person to share with.',
            'student_agreed.accepted' => 'Confirm that the student agreed to share this with the people chosen.',
        ];
    }
}
