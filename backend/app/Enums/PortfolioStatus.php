<?php

namespace App\Enums;

/**
 * A growth portfolio entry (planning report v1.1, section 5, "Growth and
 * student voice"):
 *
 *   draft -> shared -> withdrawn -> shared again
 *
 * A draft is private to its author. Sharing shows the entry to an audience the
 * author chooses; withdrawing hides it from them again. Both are recorded.
 */
enum PortfolioStatus: string
{
    case Draft = 'draft';
    case Shared = 'shared';
    case Withdrawn = 'withdrawn';
}
