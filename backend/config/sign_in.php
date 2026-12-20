<?php

/*
| How long a sign-in lasts, in minutes. `idle` is the longest time without any
| use, `max` the longest time in all. A school computer is often shared, so
| the short limits apply unless the person chose "Keep me signed in".
*/

return [

    'shared' => [
        'idle' => (int) env('SIGN_IN_IDLE_MINUTES', 120),
        'max' => (int) env('SIGN_IN_MAX_MINUTES', 12 * 60),
    ],

    'remembered' => [
        'idle' => (int) env('SIGN_IN_REMEMBERED_IDLE_MINUTES', 30 * 24 * 60),
        'max' => (int) env('SIGN_IN_REMEMBERED_MAX_MINUTES', 90 * 24 * 60),
    ],

];
