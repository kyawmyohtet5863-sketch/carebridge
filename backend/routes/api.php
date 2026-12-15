<?php

use App\Http\Controllers\Api\V1\AcademicYearController;
use App\Http\Controllers\Api\V1\AssignmentCopyController;
use App\Http\Controllers\Api\V1\AttendanceController;
use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BrandingController;
use App\Http\Controllers\Api\V1\ChildProfileController;
use App\Http\Controllers\Api\V1\EnrollmentMoveController;
use App\Http\Controllers\Api\V1\ExamPeriodController;
use App\Http\Controllers\Api\V1\FamilyRequestController;
use App\Http\Controllers\Api\V1\GuardianController;
use App\Http\Controllers\Api\V1\LessonPeriodController;
use App\Http\Controllers\Api\V1\LinkRequestController;
use App\Http\Controllers\Api\V1\MainAdminController;
use App\Http\Controllers\Api\V1\MonthlyReportController;
use App\Http\Controllers\Api\V1\MyAccountController;
use App\Http\Controllers\Api\V1\MyAssignmentsController;
use App\Http\Controllers\Api\V1\MyFamilyRequestController;
use App\Http\Controllers\Api\V1\MyLinkRequestController;
use App\Http\Controllers\Api\V1\MyStudentsController;
use App\Http\Controllers\Api\V1\MyTimetableController;
use App\Http\Controllers\Api\V1\MyTodayController;
use App\Http\Controllers\Api\V1\OverviewController;
use App\Http\Controllers\Api\V1\ParentPortalController;
use App\Http\Controllers\Api\V1\PasswordResetController;
use App\Http\Controllers\Api\V1\PortfolioController;
use App\Http\Controllers\Api\V1\PortfolioPolicyController;
use App\Http\Controllers\Api\V1\PublicationPolicyController;
use App\Http\Controllers\Api\V1\ResultsController;
use App\Http\Controllers\Api\V1\SchoolCalendarController;
use App\Http\Controllers\Api\V1\SchoolClassController;
use App\Http\Controllers\Api\V1\SchoolSettingsController;
use App\Http\Controllers\Api\V1\SchoolTimezoneController;
use App\Http\Controllers\Api\V1\SectionController;
use App\Http\Controllers\Api\V1\SeenController;
use App\Http\Controllers\Api\V1\StudentController;
use App\Http\Controllers\Api\V1\StudentGuardianController;
use App\Http\Controllers\Api\V1\SubAdminController;
use App\Http\Controllers\Api\V1\SubjectController;
use App\Http\Controllers\Api\V1\SupportGoalController;
use App\Http\Controllers\Api\V1\SupportOversightController;
use App\Http\Controllers\Api\V1\TeacherAbsenceController;
use App\Http\Controllers\Api\V1\TeacherAssignmentController;
use App\Http\Controllers\Api\V1\TeacherController;
use App\Http\Controllers\Api\V1\TeacherFamilyRequestController;
use App\Http\Controllers\Api\V1\TimetableController;
use Illuminate\Support\Facades\Route;

/*
| CareBridge REST API, version 1. All routes are prefixed with /api/v1.
| See docs/API_CONVENTIONS.md.
*/

Route::prefix('v1')->group(function () {
    // Public. Rate limited to slow down password guessing.
    Route::post('auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:10,1');
    // The school's default language and published branding, for the sign-in page. Nothing private.
    Route::get('school', [SchoolSettingsController::class, 'show']);
    Route::get('school/logo/{hash}', [SchoolSettingsController::class, 'logo'])->where('hash', '[0-9a-f]{64}');

    // Signed in, also with a temporary password: just enough to choose one's own.
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
        Route::patch('me', [AuthController::class, 'updateMe']);
        // Its own limit ("password"): an open session must not help to guess the password.
        Route::put('me/password', [MyAccountController::class, 'updatePassword'])->middleware('throttle:5,1,password');
    });

    // Everything below requires a valid bearer token and a password nobody else knows.
    Route::middleware(['auth:sanctum', 'own_password'])->group(function () {
        Route::get('me/sessions', [MyAccountController::class, 'sessions']);
        Route::delete('me/sessions', [MyAccountController::class, 'destroyOtherSessions']);
        Route::delete('me/sessions/{session}', [MyAccountController::class, 'destroySession']);

        // Administration panel: Main Admin and Sub-admins. A Main Admin may do
        // everything; a Sub-admin only what has been granted to them, checked
        // by `capability:` here (school-wide actions) or per section in the
        // controllers and services (see AccessService).
        Route::middleware('role:main_admin,sub_admin')->group(function () {
            // The overview's work queue, within each administrator's own access.
            Route::get('overview', OverviewController::class);

            // School structure: anyone in the panel may read it; changing it needs settings.academic.
            Route::apiResource('academic-years', AcademicYearController::class)->only(['index', 'show']);
            Route::apiResource('classes', SchoolClassController::class)->only(['index', 'show']);
            Route::apiResource('sections', SectionController::class)->only(['index', 'show']);
            Route::apiResource('subjects', SubjectController::class)->only(['index', 'show']);
            Route::patch('school', [SchoolSettingsController::class, 'update'])->middleware('capability:settings.language');

            // Branding: editing the draft and publishing it are separate grants.
            Route::get('branding', [BrandingController::class, 'show']);
            Route::middleware('capability:branding.edit')->group(function () {
                Route::put('branding/draft', [BrandingController::class, 'update']);
                Route::post('branding/draft/logo', [BrandingController::class, 'storeLogo'])->middleware('throttle:20,1');
                Route::delete('branding/draft/logo', [BrandingController::class, 'destroyLogo']);
                Route::post('branding/draft/restore', [BrandingController::class, 'restore']);
            });
            Route::post('branding/publish', [BrandingController::class, 'publish'])->middleware('capability:branding.publish');

            Route::get('calendar', [SchoolCalendarController::class, 'show']);

            Route::middleware('capability:settings.academic')->group(function () {
                Route::put('calendar/weekly-days-off', [SchoolCalendarController::class, 'updateWeeklyDaysOff']);
                Route::post('calendar/closures', [SchoolCalendarController::class, 'storeClosure']);
                Route::delete('calendar/closures/{closure}', [SchoolCalendarController::class, 'destroyClosure'])->whereNumber('closure');
                Route::apiResource('academic-years', AcademicYearController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('classes', SchoolClassController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('sections', SectionController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('subjects', SubjectController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('exam-periods', ExamPeriodController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('lesson-periods', LessonPeriodController::class)->only(['store', 'update', 'destroy']);
                Route::get('exam-periods/{exam_period}/grade-bands', [ExamPeriodController::class, 'gradeBands']);
                Route::put('exam-periods/{exam_period}/grade-bands', [ExamPeriodController::class, 'updateGradeBands']);
            });

            // Students (students.manage, per section)
            Route::apiResource('students', StudentController::class);
            Route::get('enrollment-moves', [EnrollmentMoveController::class, 'show']);
            Route::post('enrollment-moves', [EnrollmentMoveController::class, 'store']);

            // Who teaches which subject in which section (assignments.manage, per section)
            Route::apiResource('teacher-assignments', TeacherAssignmentController::class);
            Route::get('assignment-copies', [AssignmentCopyController::class, 'show']);
            Route::post('assignment-copies', [AssignmentCopyController::class, 'store']);
            Route::get('teachers', [TeacherController::class, 'index']);

            // Weekly timetable (assignments.manage, per section)
            Route::get('lesson-periods', [LessonPeriodController::class, 'index']);
            Route::get('timetable/day', [TimetableController::class, 'day']);
            Route::get('timetable/teachers/{teacher}', [TimetableController::class, 'teacher']);
            Route::get('timetable/sections/{section}', [TimetableController::class, 'section'])->whereNumber('section');
            Route::put('timetable/sections/{section}/slot', [TimetableController::class, 'updateSlot'])->whereNumber('section');

            // Teacher absence and cover (assignments.manage: the absence school-wide, cover per section)
            Route::apiResource('teacher-absences', TeacherAbsenceController::class)->whereNumber('teacher_absence');
            Route::put('teacher-absences/{teacher_absence}/cover', [TeacherAbsenceController::class, 'updateCover'])->whereNumber('teacher_absence');

            // Guardian links (guardian_links.verify, per section of the student)
            Route::get('link-requests', [LinkRequestController::class, 'index']);
            Route::get('link-requests/{link_request}', [LinkRequestController::class, 'show']);
            Route::get('link-requests/{link_request}/lookup', [LinkRequestController::class, 'lookup']);
            Route::post('link-requests/{link_request}/approve', [LinkRequestController::class, 'approve']);
            Route::post('link-requests/{link_request}/reject', [LinkRequestController::class, 'reject']);
            Route::get('students/{student}/guardian-links', [StudentGuardianController::class, 'index']);
            Route::post('students/{student}/guardians', [StudentGuardianController::class, 'store']);
            Route::post('students/{student}/guardians/{guardian}/revoke', [StudentGuardianController::class, 'revoke']);

            // Family requests (requests.manage, per section of the student)
            Route::get('family-requests', [FamilyRequestController::class, 'index']);
            Route::get('family-requests/{family_request}', [FamilyRequestController::class, 'show']);
            Route::post('family-requests/{family_request}/take', [FamilyRequestController::class, 'take']);
            Route::post('family-requests/{family_request}/resolve', [FamilyRequestController::class, 'resolve']);
            Route::post('family-requests/{family_request}/assign', [FamilyRequestController::class, 'assign']);

            // Governance events: everything for the Main Admin, a part with audit.read
            // (see the controller for what is left out, and why).
            Route::get('audit-log', AuditLogController::class);

            // Support oversight, read only (support.manage, per section of the student)
            Route::get('support-goals', [SupportOversightController::class, 'index']);
            Route::get('support-goals/{goal}', [SupportOversightController::class, 'show']);

            // Report approval (reports.review / reports.publish, per section)
            Route::post('monthly-reports/{report}/return', [MonthlyReportController::class, 'return']);
            Route::post('monthly-reports/{report}/publish', [MonthlyReportController::class, 'publish']);
            Route::post('monthly-reports/{report}/reopen', [MonthlyReportController::class, 'reopen']);
        });

        // Main Admin only: accounts and who may do what.
        Route::middleware('role:main_admin')->group(function () {
            // Which day "today" is, and how moments are shown.
            Route::get('school/timezone', [SchoolTimezoneController::class, 'show']);
            Route::put('school/timezone', [SchoolTimezoneController::class, 'update']);

            // May someone publish a report they prepared themselves?
            Route::get('publication-policy', [PublicationPolicyController::class, 'show']);
            Route::put('publication-policy', [PublicationPolicyController::class, 'update']);

            // Whom growth entries may be shared with, from now on.
            Route::get('portfolio-policy', [PortfolioPolicyController::class, 'show']);
            Route::put('portfolio-policy', [PortfolioPolicyController::class, 'update']);

            Route::apiResource('teachers', TeacherController::class)->except(['index']);
            Route::apiResource('guardians', GuardianController::class);
            // Teachers, guardians and Sub-admins who cannot sign in.
            Route::post('accounts/{account}/password-reset', PasswordResetController::class)->middleware('throttle:20,1');

            // Other Main Admins. Changes ask for the caller's own password, so they share its limit.
            Route::get('main-admins', [MainAdminController::class, 'index']);
            Route::middleware('throttle:5,1,password')->group(function () {
                Route::post('main-admins', [MainAdminController::class, 'store']);
                Route::patch('main-admins/{main_admin}', [MainAdminController::class, 'update']);
                Route::post('main-admins/{main_admin}/password-reset', [MainAdminController::class, 'resetPassword']);
            });

            Route::get('access/capabilities', [SubAdminController::class, 'capabilities']);
            Route::get('sub-admins', [SubAdminController::class, 'index']);
            Route::post('sub-admins', [SubAdminController::class, 'store']);
            Route::patch('sub-admins/{sub_admin}', [SubAdminController::class, 'update']);
            Route::get('sub-admins/{sub_admin}/grants', [SubAdminController::class, 'grants']);
            Route::post('sub-admins/{sub_admin}/grants', [SubAdminController::class, 'grant']);
            Route::post('access-grants/{access_grant}/revoke', [SubAdminController::class, 'revoke']);
        });

        // Attendance: teachers for the sections they teach, administrators
        // with attendance.record or attendance.correct (checked per section in AttendanceService).
        Route::middleware('role:main_admin,sub_admin,teacher')->group(function () {
            Route::get('attendance', [AttendanceController::class, 'index']);
            Route::post('attendance/bulk', [AttendanceController::class, 'bulk']);
            Route::get('attendance/summary', [AttendanceController::class, 'summary']);
            Route::get('attendance/history', [AttendanceController::class, 'history']);
        });

        // Marks, comments, and report submission: teachers for the sections and
        // subjects they teach, administrators with the matching capability
        // (checked in ResultsService and ReportService).
        Route::middleware('role:main_admin,sub_admin,teacher')->group(function () {
            Route::get('exam-periods', [ExamPeriodController::class, 'index']);
            Route::get('exam-periods/{exam_period}', [ExamPeriodController::class, 'show']);

            Route::get('results', [ResultsController::class, 'index']);
            Route::post('results/bulk', [ResultsController::class, 'bulk']);
            Route::get('results/history', [ResultsController::class, 'history']);

            Route::get('monthly-reports', [MonthlyReportController::class, 'index']);
            Route::get('monthly-reports/{report}', [MonthlyReportController::class, 'show']);
            Route::get('monthly-reports/{report}/pdf', [MonthlyReportController::class, 'pdf']);
            Route::put('monthly-reports/{report}/comment', [MonthlyReportController::class, 'comment']);
            Route::post('monthly-reports/{report}/submit', [MonthlyReportController::class, 'submit']);
        });

        // Growth portfolio: teachers and guardians in a student's portfolio
        // circle (PortfolioService). Drafts are private to their author;
        // administrators have no portfolio access, by design.
        // "New" badges: the reader has looked at a list (SeenMarkers).
        Route::post('seen', SeenController::class)->middleware('role:teacher,guardian');

        Route::middleware('role:teacher,guardian')->prefix('portfolio')->group(function () {
            Route::get('students', [PortfolioController::class, 'students']);
            Route::get('students/{student}', [PortfolioController::class, 'show']);
            Route::post('students/{student}/entries', [PortfolioController::class, 'store']);
            Route::patch('entries/{entry}', [PortfolioController::class, 'update']);
            Route::delete('entries/{entry}', [PortfolioController::class, 'destroy']);
            Route::post('entries/{entry}/share', [PortfolioController::class, 'share']);
            Route::post('entries/{entry}/withdraw', [PortfolioController::class, 'withdraw']);
            Route::get('entries/{entry}/revisions', [PortfolioController::class, 'revisions']);
        });

        // Support goals: teachers and guardians in a student's circle
        // (SupportService). Teachers propose and move goals on; guardians agree
        // or add context. Administrators read goals through support oversight.
        Route::middleware('role:teacher,guardian')->prefix('support')->group(function () {
            Route::get('students/{student}', [SupportGoalController::class, 'index']);
            Route::post('students/{student}/goals', [SupportGoalController::class, 'store']);
            foreach (['agree', 'comment', 'start', 'review', 'continue', 'complete', 'close', 'revise'] as $step) {
                Route::post("goals/{goal}/{$step}", [SupportGoalController::class, $step]);
            }
        });

        // Teachers: their own work. The teacher always comes from the token.
        Route::middleware('role:teacher')->prefix('my')->group(function () {
            Route::get('assignments', MyAssignmentsController::class);
            Route::get('today', MyTodayController::class);
            Route::get('timetable', MyTimetableController::class);
            Route::get('students', [MyStudentsController::class, 'index']);
            Route::get('students/{student}', [MyStudentsController::class, 'show']);
            Route::get('family-requests', [TeacherFamilyRequestController::class, 'index']);
            Route::get('family-requests/{family_request}', [TeacherFamilyRequestController::class, 'show']);
            Route::post('family-requests/{family_request}/resolve', [TeacherFamilyRequestController::class, 'resolve']);
            Route::post('family-requests/{family_request}/hand-back', [TeacherFamilyRequestController::class, 'handBack']);
        });

        // Parents and guardians: their own verified children only, published
        // reports only (checked in ParentPortalController). Link requests ask
        // the school to verify a relationship; they grant nothing by themselves.
        Route::middleware('role:guardian')->prefix('my')->group(function () {
            Route::get('link-requests', [MyLinkRequestController::class, 'index']);
            Route::post('link-requests', [MyLinkRequestController::class, 'store'])->middleware('throttle:10,1');
            Route::post('link-requests/{link_request}/withdraw', [MyLinkRequestController::class, 'withdraw']);
            Route::get('requests', [MyFamilyRequestController::class, 'index']);
            Route::post('requests/{family_request}/withdraw', [MyFamilyRequestController::class, 'withdraw']);
            Route::post('children/{student}/requests', [MyFamilyRequestController::class, 'store'])->middleware('throttle:10,1');
            Route::get('children', [ParentPortalController::class, 'children']);
            Route::get('children/{student}/reports', [ParentPortalController::class, 'reports']);
            Route::get('children/{student}/reports/{report}', [ParentPortalController::class, 'report']);
            Route::get('children/{student}/reports/{report}/pdf', [ParentPortalController::class, 'reportPdf']);
            Route::post('children/{student}/reports/{report}/receipt', [ParentPortalController::class, 'confirmReceipt']);
            Route::get('children/{student}/attendance', [ParentPortalController::class, 'attendance']);
            Route::get('children/{student}/timetable', [ParentPortalController::class, 'timetable']);
            Route::get('children/{student}/profile', [ChildProfileController::class, 'show']);
        });
    });
});
