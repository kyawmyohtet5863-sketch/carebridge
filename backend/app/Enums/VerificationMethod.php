<?php

namespace App\Enums;

/**
 * How the school confirmed a guardian relationship. The school's approved
 * practice is still an open decision (planning report v1.1, section 11,
 * question 2); these are placeholders to confirm with the school.
 */
enum VerificationMethod: string
{
    case InPerson = 'in_person';
    case EnrollmentRecords = 'enrollment_records';
    case SignedForm = 'signed_form';
    /** Linked before verification was recorded. Never chosen for new links. */
    case Legacy = 'legacy';

    public function label(): string
    {
        return match ($this) {
            self::InPerson => 'Identity checked in person',
            self::EnrollmentRecords => 'Named on the enrollment records',
            self::SignedForm => 'Signed form from an existing guardian',
            self::Legacy => 'Linked before verification was recorded',
        };
    }

    /** @return list<self> */
    public static function selectable(): array
    {
        return [self::InPerson, self::EnrollmentRecords, self::SignedForm];
    }

    /** @return list<string> */
    public static function selectableValues(): array
    {
        return array_map(fn (self $m) => $m->value, self::selectable());
    }
}
