<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\PortfolioContext;
use App\Enums\PortfolioKind;
use App\Services\AttendanceService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST /portfolio/students/{student}/entries and PATCH /portfolio/entries/{entry}
 *
 * The observation says what happened ("practised passing with teammates
 * twice"); what it might show goes in `interpretation`, kept separate
 * (planning report v1.1, section 5). `reason` is needed when changing an
 * entry that has been shared (checked in PortfolioService).
 */
class PortfolioEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // PortfolioController checks the student and the author.
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $required = $this->isMethod('PATCH') ? 'sometimes' : 'required';

        return [
            'kind' => [$required, Rule::enum(PortfolioKind::class)],
            'context' => [$required, Rule::enum(PortfolioContext::class)],
            'occurred_on' => [$required, 'date_format:Y-m-d', 'before_or_equal:'.app(AttendanceService::class)->today()->toDateString()],
            'title' => [$required, 'string', 'max:150'],
            'observation' => [$required, 'string', 'max:2000'],
            'interpretation' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'student_words' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'next_step' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, mixed> the entry's content, without the reason */
    public function content(): array
    {
        return collect($this->validated())->except('reason')->all();
    }
}
