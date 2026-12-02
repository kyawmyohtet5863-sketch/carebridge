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
import { AdminDashboardPage, ParentDashboardPage } from '../features/dashboards/DashboardPage'
import { TeacherHomePage } from '../features/dashboards/TeacherHomePage'
import { GuardiansPage } from '../features/people/GuardiansPage'
import { StudentDetailPage } from '../features/people/StudentDetailPage'
import { StudentsPage } from '../features/people/StudentsPage'
import { TeachersPage } from '../features/people/TeachersPage'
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
        </Route>
        <Route
          path="parent"
          element={
            <RequireAuth roles={['guardian']}>
              <ParentDashboardPage />
            </RequireAuth>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
