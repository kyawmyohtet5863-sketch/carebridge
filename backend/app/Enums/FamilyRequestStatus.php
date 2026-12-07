<?php

namespace App\Enums;

/**
 * Submitted -> InProgress (someone at the school owns it) -> Resolved, with an
 * outcome and a response. The guardian can withdraw it until it is resolved.
 */
enum FamilyRequestStatus: string
{
    case Submitted = 'submitted';
    case InProgress = 'in_progress';
    case Resolved = 'resolved';
    case Withdrawn = 'withdrawn';

    public function isOpen(): bool
    {
        return $this === self::Submitted || $this === self::InProgress;
    }
}
