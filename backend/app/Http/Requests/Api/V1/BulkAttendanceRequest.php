<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\AttendanceStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST /attendance/bulk
 * { section_id, date: "2026-11-02", reason?, records: [{ student_id, status, remarks?, version }] }
 *
 * `version` is the row's version from GET /attendance (null if nothing was
 * saved). `reason` is needed when correcting values saved on an earlier day.
 *
 * Permission and date rules are checked in AttendanceService.
 */
class BulkAttendanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'section_id' => ['required', 'integer', 'exists:sections,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'records' => ['required', 'array', 'min:1', 'max:200'],
            'records.*.student_id' => ['required', 'uuid', 'distinct'],
            'records.*.status' => ['required', Rule::enum(AttendanceStatus::class)],
            'records.*.remarks' => ['sometimes', 'nullable', 'string', 'max:255'],
            'records.*.version' => ['present', 'nullable', 'string', 'max:64'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'records.*.student_id.distinct' => 'Each student may only appear once.',
            'records.*.status.enum' => 'The status must be present, absent, late, or leave.',
            'records.*.version.present' => 'Send the version each row was loaded with (null if nothing was saved).',
        ];
    }
}
