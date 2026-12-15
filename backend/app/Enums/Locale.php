<?php

namespace App\Enums;

/** The confirmed interface languages (planning report v1.1, section 7). */
enum Locale: string
{
    case English = 'en';
    case Myanmar = 'my';

    /** Each language's name in that language, as shown in the language switch. */
    public function nativeName(): string
    {
        return match ($this) {
            self::English => 'English',
            self::Myanmar => 'မြန်မာ',
        };
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
