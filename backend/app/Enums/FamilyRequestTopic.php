<?php

namespace App\Enums;

/** What a family request is about, so the right person can take it. */
enum FamilyRequestTopic: string
{
    case Profile = 'profile';
    case Attendance = 'attendance';
    case Report = 'report';
    case Support = 'support';
    case Other = 'other';
}
