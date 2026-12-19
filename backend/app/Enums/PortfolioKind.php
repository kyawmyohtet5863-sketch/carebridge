<?php

namespace App\Enums;

/**
 * What a portfolio entry is about. An entry is contextual evidence, never a
 * talent classification or a score (planning report v1.1, sections 1 and 5).
 */
enum PortfolioKind: string
{
    case Activity = 'activity';
    case Interest = 'interest';
    case Achievement = 'achievement';
}
