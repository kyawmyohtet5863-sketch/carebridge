<?php

namespace App\Enums;

/**
 * Planning report v1.1, section 2: three panels, four account roles.
 * Main Admin and Sub-admin both use the Administration panel; a Sub-admin can
 * only do what has been granted to them (see Capability and AccessService).
 */
enum UserRole: string
{
    case MainAdmin = 'main_admin';
    case SubAdmin = 'sub_admin';
    case Teacher = 'teacher';
    case Guardian = 'guardian';

    /** Uses the Administration panel. */
    public function isAdministrator(): bool
    {
        return $this === self::MainAdmin || $this === self::SubAdmin;
    }
}
