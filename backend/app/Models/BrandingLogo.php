<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A cleaned PNG logo (App\Services\LogoImage). Never changed after it is stored. */
#[Fillable(['hash', 'data'])]
class BrandingLogo extends Model
{
    /** @return HasMany<Branding, $this> */
    public function brandings(): HasMany
    {
        return $this->hasMany(Branding::class, 'logo_id');
    }

    public function dataUri(): string
    {
        return 'data:image/png;base64,'.$this->data;
    }

    /** Where clients fetch a published logo, relative to /api/v1. */
    public function path(): string
    {
        return "/school/logo/{$this->hash}";
    }
}
