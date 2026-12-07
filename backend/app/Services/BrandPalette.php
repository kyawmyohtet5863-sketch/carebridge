<?php

namespace App\Services;

/**
 * Turns the one colour a school picks for a role into the role's whole scale
 * (design/README.md), and checks that text stays readable with it.
 *
 * The picked colour becomes shade 700: buttons, links and the school's name.
 * Lighter shades are mixed with white, darker ones with black. Clients get
 * the finished scale, so web, mobile and PDF can never differ.
 */
class BrandPalette
{
    /** Share of white (positive) or black (negative) mixed into the picked colour. */
    private const MIX = [
        '50' => 0.95, '100' => 0.88, '200' => 0.74, '300' => 0.56, '400' => 0.36, '500' => 0.2,
        '600' => 0.1, '700' => 0.0, '800' => -0.18, '900' => -0.32, '950' => -0.55,
    ];

    /** WCAG 2.2 AA for text (design/tokens.json, contrast.text). */
    public const MIN_CONTRAST = 4.5;

    /** @return array<int|string, string> shade => #rrggbb */
    public static function for(string $role, ?string $color): array
    {
        return $color === null
            ? config("branding.colors.{$role}")
            : array_map(fn (float $share) => self::mix($color, $share), self::MIX);
    }

    /**
     * The lowest contrast of the text pairs screens use: white on a 700
     * button, and 700 text on white, on the page background (neutral-50,
     * #f8fafc) and on the role's own lightest shade.
     */
    public static function lowestContrast(string $color): float
    {
        return min(array_map(
            fn (string $background) => self::contrast($color, $background),
            ['#ffffff', '#f8fafc', self::mix($color, self::MIX['50'])],
        ));
    }

    /** WCAG 2.2 contrast ratio, from 1 to 21. */
    public static function contrast(string $a, string $b): float
    {
        $light = max(self::luminance($a), self::luminance($b));
        $dark = min(self::luminance($a), self::luminance($b));

        return ($light + 0.05) / ($dark + 0.05);
    }

    private static function mix(string $color, float $share): string
    {
        $target = $share > 0 ? 255 : 0;
        $channels = array_map(
            fn (int $c) => (int) round($c + ($target - $c) * abs($share)),
            self::channels($color),
        );

        return vsprintf('#%02x%02x%02x', $channels);
    }

    private static function luminance(string $color): float
    {
        [$r, $g, $b] = array_map(function (int $channel) {
            $c = $channel / 255;

            return $c <= 0.04045 ? $c / 12.92 : (($c + 0.055) / 1.055) ** 2.4;
        }, self::channels($color));

        return 0.2126 * $r + 0.7152 * $g + 0.0722 * $b;
    }

    /** @return list<int> */
    private static function channels(string $color): array
    {
        return array_map(hexdec(...), str_split(substr($color, 1), 2));
    }
}
