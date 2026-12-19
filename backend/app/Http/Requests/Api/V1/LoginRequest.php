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
            // Shown in the account's list of signed-in devices, e.g. "Chrome, Android".
            'device_name' => ['sometimes', 'string', 'max:100'],
            // "Keep me signed in", for the person's own device (config/sign_in.php).
            'remember' => ['sometimes', 'boolean'],
        ];
    }
}
