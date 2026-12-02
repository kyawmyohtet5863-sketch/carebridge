<?php

namespace App\Enums;

/**
 * Monthly report workflow (README "Core report workflow"):
 *
 *   draft -> submitted -> published -> archived
 *               |
 *               +-> returned -> (corrected) -> submitted
 *
 * A returned report stays "returned" while the teacher corrects it, so the
 * reason remains visible, and is then submitted again.
 */
enum ReportStatus: string
{
    case Draft = 'draft';
    case Submitted = 'submitted';
    case Returned = 'returned';
    case Published = 'published';
    case Archived = 'archived';

    /** @return list<self> */
    public function allowedNext(): array
    {
        return match ($this) {
            self::Draft => [self::Submitted],
            self::Submitted => [self::Published, self::Returned],
            self::Returned => [self::Draft, self::Submitted],
            self::Published => [self::Archived],
            self::Archived => [],
        };
    }

    public function canTransitionTo(self $next): bool
    {
        return in_array($next, $this->allowedNext(), true);
    }

    /** Teachers may only change marks and comments while the report is editable. */
    public function isEditableByTeacher(): bool
    {
        return in_array($this, [self::Draft, self::Returned], true);
    }

    /** Guardians may only see published and historical archived reports. */
    public function isVisibleToGuardians(): bool
    {
        return in_array($this, [self::Published, self::Archived], true);
    }

    /** @return list<string> */
    public static function guardianVisibleValues(): array
    {
        return [self::Published->value, self::Archived->value];
    }
}
