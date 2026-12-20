<?php

namespace App\Http\Requests\Api\V1;

use App\Models\AcademicYear;
use App\Models\ExamPeriod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Create (POST) or fully update (PUT) an exam period.
 * The period must fit inside its academic year. Its maximum mark cannot change
 * once marks have been entered against it.
 */
class ExamPeriodRequest extends FormRequest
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
        /** @var ExamPeriod|null $period */
        $period = $this->route('exam_period');

        return [
            'academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'name' => [
                'required', 'string', 'max:100',
                Rule::unique('exam_periods', 'name')
                    ->where('academic_year_id', $this->integer('academic_year_id'))
                    ->ignore($period),
            ],
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:starts_on'],
            'max_mark' => ['required', 'numeric', 'gt:0', 'max:999.99', 'decimal:0,2'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.unique' => 'This academic year already has an exam period with this name.',
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $year = AcademicYear::find($this->integer('academic_year_id'));
            $starts = $this->string('starts_on')->value();
            $ends = $this->string('ends_on')->value();
            if ($starts < $year->starts_on->toDateString() || $ends > $year->ends_on->toDateString()) {
                $validator->errors()->add('starts_on', "The exam period must be within the {$year->name} academic year.");
            }

            /** @var ExamPeriod|null $period */
            $period = $this->route('exam_period');
            if ($period && $period->results()->exists()) {
                if ((float) $this->input('max_mark') !== (float) $period->max_mark) {
                    $validator->errors()->add('max_mark', 'The maximum mark cannot change after marks have been entered.');
                }
                if ($this->integer('academic_year_id') !== $period->academic_year_id) {
                    $validator->errors()->add('academic_year_id', 'The academic year cannot change after marks have been entered.');
                }
            }
        }];
    }
}
