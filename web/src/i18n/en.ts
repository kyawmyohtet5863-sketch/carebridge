/**
 * English interface text: the source of truth for every message key.
 *
 * - Keys are stable identifiers; never show a key or a stored value (such as
 *   "present") to people.
 * - `{name}` placeholders are filled in by `t(key, { name })`.
 * - Only interface text belongs here. Student names, comments and other text
 *   people wrote are shown as written, never translated (planning report v1.1, section 7).
 */
import { enStaff } from './en.staff'

export const en = {
  // App shell
  'app.name': 'CareBridge',
  'app.tagline': 'Student attendance and monthly result reporting for teachers, administrators, and parents.',
  'common.loading': 'Loading…',
  'common.save': 'Save',
  'common.saved': 'Saved.',
  'common.cancel': 'Cancel',
  'common.dateRange': '{from} to {to}',
  'common.active': 'Active',
  'common.inactive': 'Inactive',
  'header.signOut': 'Sign out',
  'language.label': 'Language',
  'notFound.title': 'Page not found',
  'notFound.backHome': 'Back to home',
  'access.denied': 'You do not have access to this page. Ask the Main Admin if you need it.',

  'role.main_admin': 'Main Admin',
  'role.sub_admin': 'Sub-admin',
  'role.teacher': 'Teacher',
  'role.guardian': 'Parent / Guardian',

  'pagination.label': 'Pagination',
  'pagination.summary': 'Page {page} of {pages} · {total} total',
  'pagination.previous': 'Previous',
  'pagination.next': 'Next',

  // Sign in
  'home.signIn': 'Sign in',
  'login.title': 'Sign in',
  'login.email': 'Email',
  'login.password': 'Password',
  'login.submit': 'Sign in',
  'login.submitting': 'Signing in…',

  // Errors, by the API's stable codes (docs/API_CONVENTIONS.md)
  'error.network': 'Could not reach the server. Please try again.',
  'error.bad_request': 'The request could not be understood.',
  'error.unauthenticated': 'Please sign in again.',
  'error.forbidden': 'You do not have permission to do this.',
  'error.not_found': 'Not found.',
  'error.method_not_allowed': 'This action is not available.',
  'error.conflict': 'This cannot be done right now because the record has changed or is in use.',
  'error.validation_failed': 'Please check the highlighted fields.',
  'error.too_many_requests': 'Too many attempts. Please wait a minute and try again.',
  'error.pdf_unavailable': 'The PDF could not be created right now. Please try again later, or print the report.',
  'error.server_error': 'Something went wrong on the server. Please try again later.',
  'validation.required': 'This field is required.',
  'validation.in': 'Choose one of the options.',
  'validation.max': 'This is too long.',
  'validation.min': 'This is too short.',
  'validation.email': 'Enter a valid email address.',
  'validation.date': 'Enter a valid date.',
  'validation.before': 'Enter an earlier date.',
  'validation.after': 'Enter a later date.',
  'validation.uuid': 'This value is not valid.',
  'validation.exists': 'This was not found.',
  'validation.unique': 'This is already in use.',
  'validation.invalid': 'This value is not valid.',
  'validation.auth.failed': 'These credentials do not match our records.',

  // Administration menu
  'nav.administration': 'Administration',
  'nav.overview': 'Overview',
  'nav.people': 'People',
  'nav.students': 'Students',
  'nav.teachers': 'Teachers',
  'nav.guardians': 'Parents and guardians',
  'nav.linkRequests': 'Guardian link requests',
  'nav.assignments': 'Teacher assignments',
  'nav.subAdmins': 'Sub-admin access',
  'nav.records': 'Records',
  'nav.attendance': 'Attendance',
  'nav.reports': 'Monthly reports',
  'nav.structure': 'School structure',
  'nav.academicYears': 'Academic years',
  'nav.classes': 'Classes',
  'nav.sections': 'Sections',
  'nav.subjects': 'Subjects',
  'nav.examPeriods': 'Exam periods',
  'nav.settings': 'School settings',
  'nav.language': 'Language',

  // School language setting
  'settings.language.title': 'School language',
  'settings.language.intro':
    'The language people see when they have not chosen their own. Everyone can still switch for themselves. Language never changes what anyone may see or do.',
  'settings.language.field': 'Default language',

  // Attendance statuses (stored values stay in English)
  'attendance.status.present': 'Present',
  'attendance.status.absent': 'Absent',
  'attendance.status.late': 'Late',
  'attendance.status.leave': 'Leave',

  // Family panel
  'parent.kicker': 'Parent / guardian',
  'parent.title': 'My children',
  'parent.welcome': 'Welcome, {name}.',
  'parent.addChild': 'Add a child',
  'parent.empty': 'No children are linked to your account yet.',
  'parent.emptyLink': 'Ask the school to add your child',
  'parent.notEnrolled': 'Not enrolled in a class',
  'parent.noLongerEnrolled': 'No longer enrolled',
  'parent.noReports': 'No published reports yet.',
  'parent.reportCount.one': '1 published report',
  'parent.reportCount.other': '{count} published reports',
  'parent.reports': 'Reports',
  'parent.reportsFor': 'Reports for {name}',
  'parent.attendance': 'Attendance',
  'parent.attendanceFor': 'Attendance for {name}',
  'parent.backToChildren': '← My children',
  'parent.childNotLinked': 'This child is not linked to your account.',

  'childReports.title': 'Reports',
  'childReports.none': 'No reports have been published yet. Reports appear here once the school approves them.',
  'childReports.corrected': 'Corrected (version {revision})',
  'childReports.view': 'View',
  'childReports.viewAria': 'View {period} report',

  'report.allReports': '← All reports',
  'report.print': 'Print',
  'report.downloadPdf': 'Download PDF',
  'report.downloadingPdf': 'Preparing PDF…',
  'report.notFound': 'Report not found.',
  'report.kicker': 'Monthly report · {period}',
  'report.studentNumber': 'Student number {number}',
  'report.caption': 'Marks and teacher comments',
  'report.subject': 'Subject',
  'report.mark': 'Mark',
  'report.notAssessed': 'Not assessed',
  'report.teacherComment': "Teacher's comment",
  'report.attendance': 'Attendance ({range})',
  'report.generalComment': 'General comment',
  'report.publishedBy': 'Published by {name} on {date}',
  'report.correctedVersion': 'Version {revision} (corrected)',
  'report.correctionTitle': 'This report was corrected',
  'report.correctionText': 'It replaces the version published on {date}.',
  'report.correctionReason': 'Reason: {reason}',
  'report.seeEarlier': 'See the earlier version',
  'report.earlierTitle': 'This is an earlier version',
  'report.earlierText': 'The school corrected this report. The earlier version is kept so you can compare.',
  'report.seeCurrent': 'See the current version',

  'childAttendance.title': 'Attendance',
  'childAttendance.month': 'Month',
  'childAttendance.none': 'No attendance has been recorded for this month.',

  'addChild.title': 'Add a child',
  'addChild.intro':
    "Ask the school to link a child to your account. The school checks that you are the child's parent or guardian before you can see anything, so this can take a few days. They may contact you or ask you to visit the office.",
  'addChild.studentNumber': 'Student number',
  'addChild.studentNumberHint': 'On school letters and reports, e.g. S-0001',
  'addChild.studentName': "Child's full name",
  'addChild.dateOfBirth': 'Date of birth (optional)',
  'addChild.relationship': "You are the child's…",
  'addChild.relationshipHint': 'mother, father, grandparent, aunt…',
  'addChild.note': 'Anything the school should know (optional)',
  'addChild.send': 'Send request',
  'addChild.sent': 'Request sent. The school will check it.',
  'addChild.yourRequests': 'Your requests',
  'addChild.noRequests': 'You have not asked for any children yet.',
  'addChild.requestLine': 'As {relationship} · sent {date}',
  'addChild.withdraw': 'Withdraw',
  'addChild.withdrawAria': 'Withdraw request for {name}',
  'addChild.withdrawConfirm': 'Withdraw your request for {name}?',
  'addChild.status.pending': 'Waiting for the school',
  'addChild.status.approved': 'Approved',
  'addChild.status.rejected': 'Not confirmed',
  'addChild.status.withdrawn': 'Withdrawn',
  'addChild.message.pending': 'The school is checking this request. The child appears in your list once it is approved.',
  'addChild.message.approved': 'Approved. The child is now in your list.',
  'addChild.message.rejected': 'The school could not confirm this request. Please contact the school office.',
  'addChild.message.withdrawn': 'You withdrew this request.',

  // Administration and teacher panels
  ...enStaff,
} as const

export type MessageKey = keyof typeof en
