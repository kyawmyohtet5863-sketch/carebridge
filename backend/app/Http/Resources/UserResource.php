<?php

namespace App\Http\Resources;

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
            // Administrators only: capabilities and their scope, for menus.
            // The server still checks every request.
            'access' => $this->when(
                $this->role->isAdministrator(),
                fn () => app(AccessService::class)->summary($this->resource),
            ),
        ];
    }
}
