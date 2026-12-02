<?php

namespace App\Http\Requests\Api\V1;

use App\Models\AcademicYear;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Used for both create (POST) and full update (PUT). */
class AcademicYearRequest extends FormRequest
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
        /** @var AcademicYear|null $year */
        $year = $this->route('academic_year');

        return [
            'name' => ['required', 'string', 'max:50', Rule::unique('academic_years', 'name')->ignore($year)],
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after:starts_on'],
            'is_current' => ['sometimes', 'boolean'],
        ];
    }
}
