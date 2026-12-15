<?php

namespace App\Http\Resources;

use App\Models\SchoolSetting;
use App\Models\User;
use App\Services\AccessService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public JSON shape of a user. The internal integer id is never exposed.
 *
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->public_id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role->value,
            // Signed in with a first or temporary password: nothing else opens until they choose their own.
            'must_change_password' => $this->must_change_password,
            // The account's own display language, or null to follow the school default.
            'locale' => $this->locale,
            // Shown when the account has not chosen (planning report v1.1, section 7).
            'school_locale' => SchoolSetting::current()->default_locale->value,
            // The account's own light or dark choice, or null to follow the device.
            'theme' => $this->theme,
            // Administrators only: capabilities and their scope, for menus.
            // The server still checks every request.
            'access' => $this->when(
                $this->role->isAdministrator(),
                fn () => app(AccessService::class)->summary($this->resource),
            ),
        ];
    }
}
