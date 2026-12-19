<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One subject result for one student in one exam period: a mark, or
 * `not_assessed` (no mark). No row means nothing has been recorded yet.
 */
#[Fillable(['student_id', 'exam_period_id', 'subject_id', 'mark', 'not_assessed', 'max_mark', 'entered_by'])]
class AssessmentResult extends Model
{
    protected function casts(): array
    {
        return [
            'mark' => 'decimal:2',
            'not_assessed' => 'boolean',
            'max_mark' => 'decimal:2',
        ];
    }

    /** The mark as a number; null when the student was not assessed. */
    public function markValue(): ?float
    {
        return $this->mark === null ? null : (float) $this->mark;
    }

    /** @return BelongsTo<Student, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** @return BelongsTo<ExamPeriod, $this> */
    public function examPeriod(): BelongsTo
    {
        return $this->belongsTo(ExamPeriod::class);
    }

    /** @return BelongsTo<Subject, $this> */
    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    /** @return BelongsTo<User, $this> */
    public function enteredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'entered_by');
    }
}
