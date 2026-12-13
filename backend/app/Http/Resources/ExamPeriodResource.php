<?php

namespace App\Http\Resources;

use App\Models\ExamPeriod;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ExamPeriod */
class ExamPeriodResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'starts_on' => $this->starts_on->toDateString(),
            'ends_on' => $this->ends_on->toDateString(),
            'max_mark' => (float) $this->max_mark,
            // The school's grades for this period, highest first; empty when it uses marks only.
            'grade_bands' => $this->grade_bands ?? [],
            'academic_year' => new AcademicYearResource($this->whenLoaded('academicYear')),
        ];
    }
}
