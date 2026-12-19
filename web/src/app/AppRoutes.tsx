import { Outlet, Route, Routes } from 'react-router'
import { AcademicYearsPage } from '../features/academic-structure/AcademicYearsPage'
import { ClassesPage } from '../features/academic-structure/ClassesPage'
import { SectionsPage } from '../features/academic-structure/SectionsPage'
import { SubjectsPage } from '../features/academic-structure/SubjectsPage'
import { AccountPage } from '../features/account/AccountPage'
import { AdminAttendancePage } from '../features/attendance/AdminAttendancePage'
import { TeacherAttendancePage } from '../features/attendance/TeacherAttendancePage'
import { LoginPage } from '../features/auth/LoginPage'
import { RequireAccess } from '../features/auth/RequireAccess'
import { RequireAuth } from '../features/auth/RequireAuth'
import { adminRoles } from '../features/auth/roles'
import { CopyAssignmentsPage } from '../features/administration/CopyAssignmentsPage'
import { TeacherAssignmentsPage } from '../features/administration/TeacherAssignmentsPage'
import { AdminOverviewPage } from '../features/dashboards/AdminOverviewPage'
import { TeacherHomePage } from '../features/dashboards/TeacherHomePage'
import { ChildAttendancePage } from '../features/parent-reports/ChildAttendancePage'
import { ChildProfilePage } from '../features/parent-reports/ChildProfilePage'
import { ChildTimetablePage } from '../features/parent-reports/ChildTimetablePage'
import { ChildReportsPage } from '../features/parent-reports/ChildReportsPage'
import { AddChildPage } from '../features/parent-reports/AddChildPage'
import { ParentHomePage } from '../features/parent-reports/ParentHomePage'
import { PublishedReportPage } from '../features/parent-reports/PublishedReportPage'
import { PortfolioStudentsPage } from '../features/portfolio/PortfolioStudentsPage'
import { StudentPortfolioPage } from '../features/portfolio/StudentPortfolioPage'
import { TeacherRequestPage } from '../features/family-requests/TeacherRequestPage'
import { TeacherRequestsPage } from '../features/family-requests/TeacherRequestsPage'
import { MyStudentPage } from '../features/students/MyStudentPage'
import { MyStudentsPage } from '../features/students/MyStudentsPage'
import { SupportGoalsPage } from '../features/support/SupportGoalsPage'
import { SupportOversightGoalPage } from '../features/support/SupportOversightGoalPage'
import { SupportOversightPage } from '../features/support/SupportOversightPage'
import { FamilyRequestDetailPage } from '../features/family-requests/FamilyRequestDetailPage'
import { FamilyRequestsPage } from '../features/family-requests/FamilyRequestsPage'
import { MyRequestsPage } from '../features/family-requests/MyRequestsPage'
import { LinkRequestDetailPage } from '../features/guardian-links/LinkRequestDetailPage'
import { LinkRequestsPage } from '../features/guardian-links/LinkRequestsPage'
import { GuardiansPage } from '../features/people/GuardiansPage'
import { StudentDetailPage } from '../features/people/StudentDetailPage'
import { StudentsPage } from '../features/people/StudentsPage'
import { MoveClassPage } from '../features/people/MoveClassPage'
import { TeachersPage } from '../features/people/TeachersPage'
import { MainAdminsPage } from '../features/access/MainAdminsPage'
import { SubAdminDetailPage } from '../features/access/SubAdminDetailPage'
import { SubAdminsPage } from '../features/access/SubAdminsPage'
import { BrandingSettingsPage } from '../features/settings/BrandingSettingsPage'
import { LanguageSettingsPage } from '../features/settings/LanguageSettingsPage'
import { PortfolioSharingSettingsPage } from '../features/settings/PortfolioSharingSettingsPage'
import { PublishingSettingsPage } from '../features/settings/PublishingSettingsPage'
import { TimezoneSettingsPage } from '../features/settings/TimezoneSettingsPage'
import { AdminReportsPage } from '../features/results/AdminReportsPage'
import { ExamPeriodsPage } from '../features/results/ExamPeriodsPage'
import { GradeBandsPage } from '../features/results/GradeBandsPage'
import { ReportDetailPage } from '../features/results/ReportDetailPage'
import { TeacherMarksPage } from '../features/results/TeacherMarksPage'
import { TeacherReportsPage } from '../features/results/TeacherReportsPage'
import { useTheme } from '../features/theme/useTheme'
import { AuditLogPage } from '../features/audit/AuditLogPage'
import { SchoolCalendarPage } from '../features/calendar/SchoolCalendarPage'
import { AbsencePage } from '../features/absences/AbsencePage'
import { AbsencesPage } from '../features/absences/AbsencesPage'
import { LessonTimesPage } from '../features/timetable/LessonTimesPage'
import { MyTimetablePage } from '../features/timetable/MyTimetablePage'
import { TimetablePage } from '../features/timetable/TimetablePage'
import { AdminLayout } from '../layouts/AdminLayout'
import { MainLayout } from '../layouts/MainLayout'
import { HomePage } from './HomePage'
import { NotFoundPage } from './NotFoundPage'

export function AppRoutes() {
  useTheme()

  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route
          path="account"
          element={
            <RequireAuth>
              <AccountPage />
            </RequireAuth>
          }
        />

        <Route
          path="admin"
          element={
            <RequireAuth roles={adminRoles}>
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route index element={<AdminOverviewPage />} />
          <Route
            path="academic-years"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <AcademicYearsPage />
              </RequireAccess>
            }
          />
          <Route
            path="classes"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <ClassesPage />
              </RequireAccess>
            }
          />
          <Route
            path="sections"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <SectionsPage />
              </RequireAccess>
            }
          />
          <Route
            path="subjects"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <SubjectsPage />
              </RequireAccess>
            }
          />
          <Route
            path="students"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('students.manage')}>
                <StudentsPage />
              </RequireAccess>
            }
          />
          <Route
            path="move-class"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('students.manage')}>
                <MoveClassPage />
              </RequireAccess>
            }
          />
          <Route
            path="students/:studentId"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('students.manage')}>
                <StudentDetailPage />
              </RequireAccess>
            }
          />
          <Route
            path="teachers"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <TeachersPage />
              </RequireAccess>
            }
          />
          <Route
            path="guardians"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <GuardiansPage />
              </RequireAccess>
            }
          />
          <Route
            path="link-requests"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('guardian_links.verify')}>
                <LinkRequestsPage />
              </RequireAccess>
            }
          />
          <Route
            path="link-requests/:requestId"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('guardian_links.verify')}>
                <LinkRequestDetailPage />
              </RequireAccess>
            }
          />
          <Route
            path="family-requests"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('requests.manage')}>
                <FamilyRequestsPage />
              </RequireAccess>
            }
          />
          <Route
            path="family-requests/:requestId"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('requests.manage')}>
                <FamilyRequestDetailPage />
              </RequireAccess>
            }
          />
          <Route
            path="support"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('support.manage')}>
                <SupportOversightPage />
              </RequireAccess>
            }
          />
          <Route
            path="support/:goalId"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('support.manage')}>
                <SupportOversightGoalPage />
              </RequireAccess>
            }
          />
          <Route
            path="copy-assignments"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('assignments.manage')}>
                <CopyAssignmentsPage />
              </RequireAccess>
            }
          />
          <Route
            path="assignments"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('assignments.manage')}>
                <TeacherAssignmentsPage />
              </RequireAccess>
            }
          />
          <Route
            path="attendance"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('attendance.record', 'attendance.correct')}>
                <AdminAttendancePage />
              </RequireAccess>
            }
          />
          <Route
            path="timetable"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('assignments.manage')}>
                <TimetablePage />
              </RequireAccess>
            }
          />
          <Route
            path="absences"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('assignments.manage')}>
                <AbsencesPage />
              </RequireAccess>
            }
          />
          <Route
            path="absences/:absenceId"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('assignments.manage')}>
                <AbsencePage />
              </RequireAccess>
            }
          />
          <Route
            path="settings/lesson-times"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <LessonTimesPage />
              </RequireAccess>
            }
          />
          <Route
            path="settings/calendar"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <SchoolCalendarPage />
              </RequireAccess>
            }
          />
          <Route
            path="exam-periods/:periodId/grades"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <GradeBandsPage />
              </RequireAccess>
            }
          />
          <Route
            path="exam-periods"
            element={
              <RequireAccess allow={(a) => a.can('settings.academic')}>
                <ExamPeriodsPage />
              </RequireAccess>
            }
          />
          <Route
            path="reports"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('reports.review', 'reports.publish', 'assessments.edit')}>
                <AdminReportsPage />
              </RequireAccess>
            }
          />
          <Route
            path="reports/:reportId"
            element={
              <RequireAccess allow={(a) => a.canAnywhere('reports.review', 'reports.publish', 'assessments.edit')}>
                <ReportDetailPage backTo="/admin/reports" backLabel="nav.reports" />
              </RequireAccess>
            }
          />
          <Route
            path="settings/branding"
            element={
              <RequireAccess allow={(a) => a.can('branding.edit') || a.can('branding.publish')}>
                <BrandingSettingsPage />
              </RequireAccess>
            }
          />
          <Route
            path="settings/language"
            element={
              <RequireAccess allow={(a) => a.can('settings.language')}>
                <LanguageSettingsPage />
              </RequireAccess>
            }
          />
          <Route
            path="settings/timezone"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <TimezoneSettingsPage />
              </RequireAccess>
            }
          />
          <Route
            path="settings/publishing"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <PublishingSettingsPage />
              </RequireAccess>
            }
          />
          <Route
            path="settings/portfolio"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <PortfolioSharingSettingsPage />
              </RequireAccess>
            }
          />
          <Route
            path="audit"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin || a.can('audit.read')}>
                <AuditLogPage />
              </RequireAccess>
            }
          />
          <Route
            path="main-admins"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <MainAdminsPage />
              </RequireAccess>
            }
          />
          <Route
            path="sub-admins"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <SubAdminsPage />
              </RequireAccess>
            }
          />
          <Route
            path="sub-admins/:subAdminId"
            element={
              <RequireAccess allow={(a) => a.isMainAdmin}>
                <SubAdminDetailPage />
              </RequireAccess>
            }
          />
        </Route>

        <Route
          path="teacher"
          element={
            <RequireAuth roles={['teacher']}>
              <Outlet />
            </RequireAuth>
          }
        >
          <Route index element={<TeacherHomePage />} />
          <Route path="attendance/:sectionId" element={<TeacherAttendancePage />} />
          <Route path="results/:sectionId/:subjectId" element={<TeacherMarksPage />} />
          <Route path="sections/:sectionId/reports" element={<TeacherReportsPage />} />
          <Route path="reports/:reportId" element={<ReportDetailPage backTo="/teacher" backLabel="teacher.title" />} />
          <Route path="timetable" element={<MyTimetablePage />} />
          <Route path="students" element={<MyStudentsPage />} />
          <Route path="students/:studentId" element={<MyStudentPage />} />
          <Route path="requests" element={<TeacherRequestsPage />} />
          <Route path="requests/:requestId" element={<TeacherRequestPage />} />
          <Route path="portfolio" element={<PortfolioStudentsPage />} />
          <Route
            path="portfolio/:studentId"
            element={<StudentPortfolioPage backTo="/teacher/portfolio" backLabel="portfolio.allStudents" />}
          />
          <Route
            path="support/:studentId"
            element={<SupportGoalsPage backTo="/teacher/portfolio" backLabel="portfolio.allStudents" />}
          />
        </Route>
        <Route
          path="parent"
          element={
            <RequireAuth roles={['guardian']}>
              <Outlet />
            </RequireAuth>
          }
        >
          <Route index element={<ParentHomePage />} />
          <Route path="add-child" element={<AddChildPage />} />
          <Route path="requests" element={<MyRequestsPage />} />
          <Route path="children/:studentId/reports" element={<ChildReportsPage />} />
          <Route path="children/:studentId/reports/:reportId" element={<PublishedReportPage />} />
          <Route path="children/:studentId/attendance" element={<ChildAttendancePage />} />
          <Route path="children/:studentId/timetable" element={<ChildTimetablePage />} />
          <Route path="children/:studentId/profile" element={<ChildProfilePage />} />
          <Route
            path="children/:studentId/portfolio"
            element={<StudentPortfolioPage backTo="/parent" backLabel="parent.title" />}
          />
          <Route
            path="children/:studentId/support"
            element={<SupportGoalsPage backTo="/parent" backLabel="parent.title" />}
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
