<?php

namespace App\Http\Requests\Concerns;

use App\Services\SchoolClock;

/** `expires_at` without a timezone means the school's time, so "until 31 December" ends with that day there. */
trait ReadsSchoolTime
{
    protected function prepareForValidation(): void
    {
        if ($this->has('expires_at')) {
            $this->merge(['expires_at' => app(SchoolClock::class)->toUtc($this->input('expires_at'))]);
        }
    }
}
