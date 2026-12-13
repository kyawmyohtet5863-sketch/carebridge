<?php

namespace App\Enums;

/**
 * Monthly report workflow (README "Core report workflow"):
 *
 *   draft -> submitted -> published -> archived
 *               |            |           |
 *               |            +-----------+-> returned (reopened for correction;
 *               |                              an archived one by the Main Admin only)
 *               +-> returned -> (corrected) -> submitted
 *
 * A returned report stays "returned" while the teacher corrects it, so the
 * reason remains visible, and is then submitted again. A published report is
 * reopened the same way; families keep seeing the published version until
 * the correction is published as a new version.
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
            self::Published => [self::Archived, self::Returned],
            self::Archived => [self::Returned],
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
}
