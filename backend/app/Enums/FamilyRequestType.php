<?php

namespace App\Enums;

/** What a family asks for: a factual correction, or a conversation with the school. */
enum FamilyRequestType: string
{
    case Correction = 'correction';
    case Conversation = 'conversation';

    /** @return list<FamilyRequestOutcome> how a request of this type can end */
    public function outcomes(): array
    {
        return match ($this) {
            self::Correction => [FamilyRequestOutcome::Corrected, FamilyRequestOutcome::Declined],
            self::Conversation => [FamilyRequestOutcome::Arranged, FamilyRequestOutcome::Declined],
        };
    }
}
