<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\UserRole;
use App\Enums\VerificationMethod;
use App\Http\Requests\Concerns\ReadsSchoolTime;
use App\Models\Student;
use App\Services\GuardianLinkService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST /students/{student}/guardians: link a guardian account to a student
 * directly, still with a verification method and a reason.
 */
class GuardianLinkRequest extends FormRequest
{
    use ReadsSchoolTime;

    /** Checked before validation, so someone without the right gets 403, not field errors. */
    public function authorize(): bool
    {
        $student = $this->route('student');

        return $student instanceof Student && app(GuardianLinkService::class)->canVerify($this->user(), $student);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // The guardian's public account id (UUID). Must be a guardian, not a teacher or admin.
            'guardian_id' => [
                'required', 'uuid',
                Rule::exists('users', 'public_id')->where('role', UserRole::Guardian->value),
            ],
            'relationship' => ['sometimes', 'nullable', 'string', 'max:50'],
            'verification_method' => ['required', Rule::in(VerificationMethod::selectableValues())],
            'reason' => ['required', 'string', 'max:500'],
            'expires_at' => ['sometimes', 'nullable', 'date', 'after:now'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'guardian_id.exists' => 'The selected guardian does not exist.',
            'verification_method.required' => 'Record how the relationship was checked.',
            'reason.required' => 'Record why this guardian should see the student.',
        ];
    }
}
