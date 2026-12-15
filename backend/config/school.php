<?php

/*
| School-specific settings.
*/

return [

    /*
    | The school's local timezone. Used to decide what "today" is for
    | attendance, so a record made at 7am local time is not filed under the
    | previous day when the server runs on UTC. Example: Asia/Yangon.
    */
    'timezone' => env('SCHOOL_TIMEZONE', 'UTC'),

    /*
    | How many days back a teacher may record or correct attendance.
    | Administrators can correct any date within the academic year.
    */
    'attendance_correction_days' => (int) env('ATTENDANCE_CORRECTION_DAYS', 7),

];
