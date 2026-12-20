<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * POST /results/bulk
 * { section_id, subject_id, exam_period_id, reason?, records: [{ student_id, mark, not_assessed?, comment?, version }] }
 *
 * A null mark removes the student's mark; a blank comment removes the comment.
 * `not_assessed: true` (with a null mark) records that the student was not
 * assessed in this subject, which is different from a zero and from no entry.
 * `version` is the row's version from GET /results (null if nothing was saved).
 * `reason` is needed when correcting values saved on an earlier day.
 * Permission, maximum mark, and locking rules are checked in ResultsService.
 */
class BulkResultsRequest extends FormRequest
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
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'exam_period_id' => ['required', 'integer', 'exists:exam_periods,id'],
            'records' => ['required', 'array', 'min:1', 'max:200'],
            'records.*.student_id' => ['required', 'uuid', 'distinct'],
            'records.*.mark' => ['present', 'nullable', 'numeric', 'min:0', 'decimal:0,2'],
            'records.*.not_assessed' => ['sometimes', 'boolean'],
            'records.*.comment' => ['sometimes', 'nullable', 'string', 'max:1000'],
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
            'records.*.mark.present' => 'Send a mark, or null to leave it empty.',
            'records.*.mark.numeric' => 'The mark must be a number.',
            'records.*.mark.min' => 'The mark cannot be negative.',
            'records.*.mark.decimal' => 'The mark may have at most two decimal places.',
            'records.*.version.present' => 'Send the version each row was loaded with (null if nothing was saved).',
        ];
    }
}
