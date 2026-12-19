<?php

namespace App\Services;

use App\Exceptions\CodedValidationException;

/**
 * Checks an uploaded logo and returns a clean copy of it.
 *
 * PNG only: every client and the PDF can show it, it can be transparent, and
 * unlike SVG it cannot contain scripts. The file is taken apart and only the
 * parts that make up the picture are kept, which removes metadata (author,
 * location, software), animation and anything hidden after the image.
 */
class LogoImage
{
    public const MAX_BYTES = 200 * 1024;

    public const MIN_SIDE = 64;

    public const MAX_SIDE = 1024;

    /** The header gives the logo a fixed height: wider than this, it pushes out the name. */
    public const MAX_RATIO = 4;

    private const SIGNATURE = "\x89PNG\r\n\x1a\n";

    private const KEPT_CHUNKS = ['IHDR', 'PLTE', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'IDAT', 'IEND'];

    public static function clean(string $file): string
    {
        if (strlen($file) > self::MAX_BYTES) {
            self::fail('logo_too_large', 'The logo file must be 200 KB or smaller.');
        }
        if (! str_starts_with($file, self::SIGNATURE)) {
            self::fail('logo_format', 'The logo must be a PNG file.');
        }

        // After the signature: length (4), type (4), data, checksum (4), repeated until IEND.
        $clean = self::SIGNATURE;
        $pixels = '';
        $header = null;
        $type = '';
        for ($at = 8; $type !== 'IEND'; $at += 12 + $length) {
            if ($at + 12 > strlen($file)) {
                self::damaged();
            }
            $length = unpack('N', $file, $at)[1];
            if ($at + 12 + $length > strlen($file)) {
                self::damaged();
            }
            $type = substr($file, $at + 4, 4);
            $data = substr($file, $at + 8, $length);
            if (unpack('N', $file, $at + 8 + $length)[1] !== crc32($type.$data) || ($header === null) !== ($type === 'IHDR')) {
                self::damaged();
            }
            if ($type === 'IHDR') {
                if ($length !== 13) {
                    self::damaged();
                }
                $header = unpack('Nwidth/Nheight', $data);
                self::checkSize($header['width'], $header['height']);
            }
            if ($type === 'IDAT') {
                $pixels .= $data;
            }
            if (in_array($type, self::KEPT_CHUNKS, true)) {
                $clean .= substr($file, $at, 12 + $length);
            }
        }

        // The size is checked, so the picture is at most 8 bytes a pixel plus a
        // little per row. The limit stops a small file from unpacking to gigabytes.
        $limit = self::MAX_SIDE * self::MAX_SIDE * 8 + 64 * 1024;
        $unpacked = $pixels === '' ? false : @gzuncompress($pixels, $limit);
        if ($unpacked === false || strlen($unpacked) < $header['height']) {
            self::damaged();
        }

        return $clean;
    }

    private static function checkSize(int $width, int $height): void
    {
        $short = min($width, $height);
        $long = max($width, $height);
        if ($short < self::MIN_SIDE || $long > self::MAX_SIDE || $long > $short * self::MAX_RATIO) {
            self::fail('logo_dimensions', 'The logo must be 64 to 1024 pixels on each side, and at most 4 times as long as it is wide.');
        }
    }

    private static function damaged(): never
    {
        self::fail('logo_damaged', 'This PNG file is damaged. Save the logo again and retry.');
    }

    private static function fail(string $code, string $message): never
    {
        throw CodedValidationException::withCodes(['logo' => [$code, $message]]);
    }
}
