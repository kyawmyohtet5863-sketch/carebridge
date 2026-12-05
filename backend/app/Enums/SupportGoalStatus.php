<?php

namespace App\Enums;

/**
 * A practical support goal (planning report v1.1, section 5, "Support goals"):
 *
 *   proposed -> agreed -> active -> reviewed -> completed
 *                                     |  \
 *                                     |   +-> active (continue, new follow-up date)
 *   any open goal -> proposed (revised: agreed again)
 *   any open goal -> closed (with a reason; never presented as failure)
 */
enum SupportGoalStatus: string
{
    case Proposed = 'proposed';
    case Agreed = 'agreed';
    case Active = 'active';
    case Reviewed = 'reviewed';
    case Completed = 'completed';
    case Closed = 'closed';

    /** Still being worked on: can be commented on, revised or closed. */
    public function isOpen(): bool
    {
        return $this !== self::Completed && $this !== self::Closed;
    }
}
