<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class LoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Anyone may attempt to log in; the controller checks credentials.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
            // Lets users see and revoke tokens per device later, e.g. "Pixel 8" or "web".
            'device_name' => ['sometimes', 'string', 'max:100'],
        ];
    }
}
