<?php

namespace App\Models;

use App\Services\BrandPalette;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The branding draft (no version) or a published version. Published versions
 * are never changed. Written only by BrandingService.
 */
class Branding extends Model
{
    /** What a school can choose. Null is always the CareBridge default. */
    public const CHOICES = ['name', 'primary_color', 'accent_color', 'logo_id'];

    protected $attributes = ['revision' => 1];

    protected function casts(): array
    {
        return ['version' => 'integer', 'revision' => 'integer', 'published_at' => 'datetime'];
    }

    /** The version clients use now, or an unsaved version 0: the CareBridge default. */
    public static function current(): self
    {
        return self::query()->whereNotNull('version')->orderByDesc('version')->with('logo')->first() ?? self::carebridge();
    }

    public static function carebridge(): self
    {
        $default = new self;
        $default->version = 0;

        return $default;
    }

    /** @return array<string, mixed> */
    public function choices(): array
    {
        return array_map(fn (string $key) => $this->getAttribute($key), array_combine(self::CHOICES, self::CHOICES));
    }

    public function displayName(): string
    {
        return $this->name ?? config('branding.name');
    }

    /** Every shade of both roles. @return array{primary: array<int|string, string>, accent: array<int|string, string>} */
    public function colors(): array
    {
        return [
            'primary' => BrandPalette::for('primary', $this->primary_color),
            'accent' => BrandPalette::for('accent', $this->accent_color),
        ];
    }

    /** @return BelongsTo<BrandingLogo, $this> */
    public function logo(): BelongsTo
    {
        return $this->belongsTo(BrandingLogo::class, 'logo_id');
    }

    /** Who last changed the draft, or who published the version. @return BelongsTo<User, $this> */
    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
