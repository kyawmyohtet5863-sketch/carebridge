import { Outlet, Route, Routes } from 'react-router'
import { AcademicYearsPage } from '../features/academic-structure/AcademicYearsPage'
import { ClassesPage } from '../features/academic-structure/ClassesPage'
import { SectionsPage } from '../features/academic-structure/SectionsPage'
import { SubjectsPage } from '../features/academic-structure/SubjectsPage'
import { AdminAttendancePage } from '../features/attendance/AdminAttendancePage'
import { TeacherAttendancePage } from '../features/attendance/TeacherAttendancePage'
import { LoginPage } from '../features/auth/LoginPage'
import { RequireAuth } from '../features/auth/RequireAuth'
import { TeacherAssignmentsPage } from '../features/administration/TeacherAssignmentsPage'
import { AdminDashboardPage } from '../features/dashboards/DashboardPage'
import { TeacherHomePage } from '../features/dashboards/TeacherHomePage'
import { ChildAttendancePage } from '../features/parent-reports/ChildAttendancePage'
import { ChildReportsPage } from '../features/parent-reports/ChildReportsPage'
import { ParentHomePage } from '../features/parent-reports/ParentHomePage'
import { PublishedReportPage } from '../features/parent-reports/PublishedReportPage'
import { GuardiansPage } from '../features/people/GuardiansPage'
import { StudentDetailPage } from '../features/people/StudentDetailPage'
import { StudentsPage } from '../features/people/StudentsPage'
import { TeachersPage } from '../features/people/TeachersPage'
import { AdminReportsPage } from '../features/results/AdminReportsPage'
import { ExamPeriodsPage } from '../features/results/ExamPeriodsPage'
import { ReportDetailPage } from '../features/results/ReportDetailPage'
import { TeacherMarksPage } from '../features/results/TeacherMarksPage'
import { TeacherReportsPage } from '../features/results/TeacherReportsPage'
import { AdminLayout } from '../layouts/AdminLayout'
import { MainLayout } from '../layouts/MainLayout'
import { HomePage } from './HomePage'
import { NotFoundPage } from './NotFoundPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />

        <Route
          path="admin"
          element={
            <RequireAuth roles={['admin']}>
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="academic-years" element={<AcademicYearsPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="sections" element={<SectionsPage />} />
          <Route path="subjects" element={<SubjectsPage />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="students/:studentId" element={<StudentDetailPage />} />
          <Route path="teachers" element={<TeachersPage />} />
          <Route path="guardians" element={<GuardiansPage />} />
          <Route path="assignments" element={<TeacherAssignmentsPage />} />
          <Route path="attendance" element={<AdminAttendancePage />} />
          <Route path="exam-periods" element={<ExamPeriodsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="reports/:reportId" element={<ReportDetailPage backTo="/admin/reports" backLabel="Monthly reports" />} />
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
          <Route path="reports/:reportId" element={<ReportDetailPage backTo="/teacher" backLabel="My classes" />} />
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
          <Route path="children/:studentId/reports" element={<ChildReportsPage />} />
          <Route path="children/:studentId/reports/:reportId" element={<PublishedReportPage />} />
          <Route path="children/:studentId/attendance" element={<ChildAttendancePage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
