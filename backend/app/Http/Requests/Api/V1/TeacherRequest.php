<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Guardian;
use App\Models\Teacher;
use Illuminate\Validation\Rule;

class TeacherRequest extends AccountRequest
{
    protected function profile(): Teacher|Guardian|null
    {
        return $this->route('teacher');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return parent::rules() + [
            'staff_number' => ['sometimes', 'nullable', 'string', 'max:30', Rule::unique('teachers', 'staff_number')->ignore($this->profile())],
        ];
    }
}
