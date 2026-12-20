<?php

namespace App\Enums;

/** Where the activity happened: school and home observations sit on one timeline. */
enum PortfolioContext: string
{
    case School = 'school';
    case Home = 'home';
}
