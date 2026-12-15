import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { AppRoutes } from '../app/AppRoutes'
import { AuthProvider } from '../features/auth/AuthProvider'
import { BrandingProvider } from '../features/branding/BrandingProvider'
import { I18nProvider } from '../i18n/I18nProvider'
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
    'attendance.record': 'school',
    'attendance.correct': 'school',
    'assessments.edit': 'school',
    'reports.review': 'school',
    'reports.publish': 'school',
    'reports.export': 'school',
    'requests.manage': 'school',
    'support.manage': 'school',
    'audit.read': 'school',
    'settings.language': 'school',
    'branding.edit': 'school',
    'branding.publish': 'school',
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
    // Every page asks for the school's branding, and signed-out ones for its
    // default language: English and no branding unless a test says otherwise.
    // The overview has nothing waiting unless a test says otherwise.
    const handler = handlers[key] ?? defaults()[key]
    if (!handler) throw new Error(`Unexpected request: ${key}`)
    return handler(init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Requests most tests do not care about. */
const defaults = (): Record<string, Handler> => ({
  'GET /school': schoolDefault('en'),
  // The teacher's Today list: a school day with nothing waiting.
  'GET /my/today': () => json(200, { data: { date: '2026-11-10', day_off: null, covers: [], attendance: [], marks: [], reports: [], family_requests: 0 } }),
  // The Administration overview: nothing waiting.
  'GET /overview': () => json(200, { data: { cover: null, link_requests: null, family_requests: null, support: null, reports: null } }),
  // Lists with "new" badges report that they were shown.
  'POST /seen': () => new Response(null, { status: 204 }),
})

/** GET /school answering with this default language. */
export const schoolDefault = (locale: 'en' | 'my') => () =>
  json(200, {
    data: {
      default_locale: locale,
      locales: [
        { code: 'en', name: 'English' },
        { code: 'my', name: 'မြန်မာ' },
      ],
    },
  })

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export const noContent = () => new Response(null, { status: 204 })

export function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BrandingProvider>
        <AuthProvider>
          <I18nProvider>
            <AppRoutes />
          </I18nProvider>
        </AuthProvider>
      </BrandingProvider>
    </MemoryRouter>,
  )
}

/** Start the test already signed in as `user` (the session is restored with GET /me). */
export function signInAs(user: User) {
  localStorage.setItem('carebridge.token', 'test-token')
  return { 'GET /me': () => json(200, { data: user }) }
}
