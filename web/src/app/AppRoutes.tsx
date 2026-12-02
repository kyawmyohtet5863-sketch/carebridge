import { Route, Routes } from 'react-router'
import { LoginPage } from '../features/auth/LoginPage'
import { RequireAuth } from '../features/auth/RequireAuth'
import {
  AdminDashboardPage,
  ParentDashboardPage,
  TeacherDashboardPage,
} from '../features/dashboards/DashboardPage'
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
              <AdminDashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="teacher"
          element={
            <RequireAuth roles={['teacher']}>
              <TeacherDashboardPage />
            </RequireAuth>
          }
        />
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
