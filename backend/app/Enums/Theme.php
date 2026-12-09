<?php

namespace App\Enums;

/** An account's own light or dark choice (planning report v1.1, section 6). Null follows the device. */
enum Theme: string
{
    case Light = 'light';
    case Dark = 'dark';
}
