<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Guardian;
use App\Models\Teacher;

class GuardianRequest extends AccountRequest
{
    protected function profile(): Teacher|Guardian|null
    {
        return $this->route('guardian');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return parent::rules() + [
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
        ];
    }
}
