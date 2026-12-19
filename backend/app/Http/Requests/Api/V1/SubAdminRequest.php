<?php

namespace App\Http\Requests\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * POST /sub-admins creates the account (no access yet); PATCH updates only the
 * fields sent. Access is given separately, one grant at a time.
 */
class SubAdminRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route middleware restricts this to the Main Admin.
    }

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
        // The Sub-admin being updated (route parameter is their public UUID).
        $userId = User::where('public_id', $this->route('sub_admin'))->value('id');
        $creating = $this->isMethod('POST');
        $required = $creating ? 'required' : 'sometimes';

        return [
            'name' => [$required, 'string', 'max:150'],
            'email' => [$required, 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($userId)],
            'password' => $creating ? ['required', 'string', Password::min(8)] : ['prohibited'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
