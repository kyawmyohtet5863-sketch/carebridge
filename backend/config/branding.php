<?php

/*
| The CareBridge default branding, used until a school publishes its own.
| Colours are the `primary` and `accent` roles of design/tokens.json (checked
| by BrandingTest). School branding can replace these two roles and nothing
| else: text, success, warning and danger colours always stay the same.
*/

return [

    'name' => 'CareBridge',

    'colors' => [
        'primary' => [
            '50' => '#f0fdfa', '100' => '#ccfbf1', '200' => '#99f6e4', '300' => '#5eead4', '400' => '#2dd4bf', '500' => '#14b8a6',
            '600' => '#0d9488', '700' => '#0f766e', '800' => '#115e59', '900' => '#134e4a', '950' => '#042f2e',
        ],
        'accent' => [
            '50' => '#eff6ff', '100' => '#dbeafe', '200' => '#bfdbfe', '300' => '#93c5fd', '400' => '#60a5fa', '500' => '#3b82f6',
            '600' => '#2563eb', '700' => '#1d4ed8', '800' => '#1e40af', '900' => '#1e3a8a', '950' => '#172554',
        ],
    ],

];
