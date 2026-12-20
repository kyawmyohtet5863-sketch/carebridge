<?php

namespace App\Enums;

/** How a request ended. Every outcome comes with a written response to the family. */
enum FamilyRequestOutcome: string
{
    case Corrected = 'corrected';
    case Arranged = 'arranged';
    case Declined = 'declined';
}
