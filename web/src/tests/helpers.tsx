import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { AppRoutes } from '../app/AppRoutes'
import { AuthProvider } from '../features/auth/AuthProvider'
import type { User } from '../types/user'

export const API = 'http://api.test/api/v1'

/** A Main Admin holds every capability for the whole school (as GET /me reports it). */
export const adminUser: User = {
  id: 'u-0',
  name: 'Demo Admin',
  email: 'admin@example.test',
  role: 'main_admin',
  access: {
    'settings.academic': 'school',
    'students.manage': 'school',
    'guardian_links.verify': 'school',
    'assignments.manage': 'school',
    'attendance.correct': 'school',
    'assessments.edit': 'school',
    'reports.review': 'school',
    'reports.publish': 'school',
  },
}

/** A Sub-admin with only the given access, e.g. { 'attendance.correct': [1] }. */
export const subAdminUser = (access: User['access']): User => ({
  id: 'u-9',
  name: 'Demo Grade 7 A Office',
  email: 'office@example.test',
  role: 'sub_admin',
  access,
})

type Handler = (init: RequestInit) => Response | Promise<Response>

/** Replace fetch with fake API responses, keyed by "METHOD /path". */
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace(API, '')}`
    const handler = handlers[key]
    if (!handler) throw new Error(`Unexpected request: ${key}`)
    return handler(init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export const noContent = () => new Response(null, { status: 204 })

export function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

/** Start the test already signed in as `user` (the session is restored with GET /me). */
export function signInAs(user: User) {
  localStorage.setItem('carebridge.token', 'test-token')
  return { 'GET /me': () => json(200, { data: user }) }
}
