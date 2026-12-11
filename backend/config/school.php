<?php

/*
| School-specific settings.
*/

return [

    /*
    | The timezone a new school starts with, read once when the database is
    | created. After that the Main Admin changes it in the app (School
    | timezone), and this value is no longer used. Example: Asia/Yangon.
    */
    'timezone' => env('SCHOOL_TIMEZONE', 'UTC'),

    /*
    | How many days back a teacher may record or correct attendance.
    | Administrators can correct any date within the academic year.
    */
    'attendance_correction_days' => (int) env('ATTENDANCE_CORRECTION_DAYS', 7),

];
