<?php

namespace App\Enums;

/**
 * What a Main Admin can grant to a Sub-admin (planning report v1.1, section 4).
 * A Main Admin implicitly holds every capability for the whole school.
 *
 * Deliberately not grantable: account management and `access.delegate`.
 * A Sub-admin can never grant anything, to themselves or to anyone else.
 */
enum Capability: string
{
    case SettingsAcademic = 'settings.academic';
    case StudentsManage = 'students.manage';
    case GuardianLinksVerify = 'guardian_links.verify';
    case AssignmentsManage = 'assignments.manage';
    case AttendanceRecord = 'attendance.record';
    case AttendanceCorrect = 'attendance.correct';
    case AssessmentsEdit = 'assessments.edit';
    case ReportsReview = 'reports.review';
    case ReportsPublish = 'reports.publish';
    case ReportsExport = 'reports.export';
    case RequestsManage = 'requests.manage';
    case SupportManage = 'support.manage';
    case AuditRead = 'audit.read';
    case SettingsLanguage = 'settings.language';
    case BrandingEdit = 'branding.edit';
    case BrandingPublish = 'branding.publish';

    public function label(): string
    {
        return match ($this) {
            self::SettingsAcademic => 'Change school structure',
            self::StudentsManage => 'Manage students and enrollment',
            self::GuardianLinksVerify => 'Verify and remove guardian links',
            self::AssignmentsManage => 'Assign teachers',
            self::AttendanceRecord => 'Take attendance',
            self::AttendanceCorrect => 'Take and correct attendance',
            self::AssessmentsEdit => 'Enter and correct marks',
            self::ReportsReview => 'Review reports and return them',
            self::ReportsPublish => 'Publish reports',
            self::ReportsExport => 'Download report PDFs',
            self::RequestsManage => 'Handle family requests',
            self::SupportManage => 'See support goals',
            self::AuditRead => 'Read the change history',
            self::SettingsLanguage => 'Change the school language',
            self::BrandingEdit => 'Edit the branding draft',
            self::BrandingPublish => 'Publish branding',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::SettingsAcademic => 'Academic years, classes, sections, subjects, and exam periods.',
            self::StudentsManage => 'Add, edit, deactivate, and enroll students.',
            self::GuardianLinksVerify => 'Approve or reject family link requests and remove links, with evidence and a reason. Decides which families see a student.',
            self::AssignmentsManage => 'Choose which teacher teaches which subject in a section, and plan its timetable.',
            self::AttendanceRecord => 'Registers for the last few days, and fixing an entry on the day it was saved. Earlier entries can be read, not changed.',
            self::AttendanceCorrect => 'Any date in the academic year, not only the last few days, with a reason for changing earlier entries.',
            self::AssessmentsEdit => 'Marks and subject comments for any subject, while reports are not submitted.',
            self::ReportsReview => 'Read monthly reports and return submitted ones for correction.',
            self::ReportsPublish => 'Make submitted reports visible to families.',
            self::ReportsExport => 'Save published reports as files. Only for reports this person may already read, so give review, publish or marks access too.',
            self::RequestsManage => 'Read and answer correction and conversation requests from families.',
            self::SupportManage => 'Read support goals and their timelines, and see which follow-ups are overdue. Read only: teachers and families agree and run the goals.',
            self::AuditRead => 'Who changed the school setup, students and reports, and when, across the whole school, with the values before and after. Accounts, access and family links stay with the Main Admin.',
            self::SettingsLanguage => 'The default display language (English or Myanmar) for accounts that have not chosen their own.',
            self::BrandingEdit => 'Prepare the school name, logo and colours. Nobody else sees them until they are published.',
            self::BrandingPublish => 'Show the prepared name, logo and colours to everyone, on every screen and report PDF.',
        };
    }

    /** School settings are shared by every class, so they cannot be granted for one section. */
    public function isSchoolWideOnly(): bool
    {
        return in_array($this, [self::SettingsAcademic, self::SettingsLanguage, self::BrandingEdit, self::BrandingPublish, self::AuditRead], true);
    }
}
