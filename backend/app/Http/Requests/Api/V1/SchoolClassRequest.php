<?php

namespace App\Http\Requests\Api\V1;

use App\Models\SchoolClass;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SchoolClassRequest extends FormRequest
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
        /** @var SchoolClass|null $class */
        $class = $this->route('class');

        return [
            'name' => ['required', 'string', 'max:50'],
            'grade_level' => ['required', 'integer', 'between:1,12', Rule::unique('classes', 'grade_level')->ignore($class)],
        ];
    }
}
