<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Guardian;
use App\Models\Teacher;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * Shared rules for teacher and guardian accounts.
 * POST creates an account (password required); PUT/PATCH updates only the fields sent.
 * A forgotten password is replaced with PasswordResetController, never here.
 */
abstract class AccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route middleware already restricts this to administrators.
    }

    /** The Teacher or Guardian being updated, or null when creating. */
    abstract protected function profile(): Teacher|Guardian|null;

    /** Emails are compared case-insensitively, so store them in lower case. */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => strtolower(trim($this->input('email')))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $creating = $this->isMethod('POST');
        $required = $creating ? 'required' : 'sometimes';

        return [
            'name' => [$required, 'string', 'max:150'],
            'email' => [$required, 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($this->profile()?->user_id)],
            'password' => $creating ? ['required', 'string', Password::min(8)] : ['prohibited'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
