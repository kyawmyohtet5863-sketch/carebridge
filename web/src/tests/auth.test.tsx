import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../app/AppRoutes'
import { AuthProvider } from '../features/auth/AuthProvider'
import type { User } from '../types/user'

const API = 'http://api.test/api/v1'

const teacher: User = { id: 'u-1', name: 'Demo Teacher', email: 'teacher@example.test', role: 'teacher' }
const guardian: User = { id: 'u-2', name: 'Demo Guardian', email: 'guardian@example.test', role: 'guardian' }

type Handler = (init: RequestInit) => Response

/** Replace fetch with fake API responses, keyed by "METHOD /path". */
function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace(API, '')}`
    const handler = handlers[key]
    if (!handler) throw new Error(`Unexpected request: ${key}`)
    return handler(init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function fillLogin(email: string, password: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('authentication', () => {
  it('sends a guest who opens a protected page to the login page', () => {
    mockApi({})
    renderAt('/admin')

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('signs a teacher in, stores the token, and opens the teacher home page', async () => {
    const fetchMock = mockApi({
      'POST /auth/login': () => json(200, { data: { token: 'token-123', user: teacher } }),
    })
    renderAt('/login')

    await fillLogin('teacher@example.test', 'password')

    expect(await screen.findByRole('heading', { name: 'My classes' })).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBe('token-123')
    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(init!.body as string)).toMatchObject({ email: 'teacher@example.test', password: 'password' })
  })

  it('shows the server message when the credentials are wrong', async () => {
    mockApi({
      'POST /auth/login': () =>
        json(422, {
          message: 'These credentials do not match our records.',
          errors: { email: ['These credentials do not match our records.'] },
        }),
    })
    renderAt('/login')

    await fillLogin('teacher@example.test', 'wrong')

    expect(await screen.findByRole('alert')).toHaveTextContent('These credentials do not match our records.')
    expect(localStorage.getItem('carebridge.token')).toBeNull()
  })

  it('restores the session from a stored token and keeps each role on its own pages', async () => {
    localStorage.setItem('carebridge.token', 'stored-token')
    const fetchMock = mockApi({ 'GET /me': () => json(200, { data: guardian }) })

    renderAt('/admin')

    // A guardian who opens /admin is sent to the parent home page instead.
    expect(await screen.findByRole('heading', { name: 'My children' })).toBeInTheDocument()
    const [, init] = fetchMock.mock.calls[0]
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer stored-token')
  })

  it('clears an expired token and asks the user to sign in again', async () => {
    localStorage.setItem('carebridge.token', 'expired-token')
    mockApi({ 'GET /me': () => json(401, { message: 'Unauthenticated.' }) })

    renderAt('/teacher')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBeNull()
  })

  it('signs out: revokes the token on the server and clears it locally', async () => {
    localStorage.setItem('carebridge.token', 'stored-token')
    const fetchMock = mockApi({
      'GET /me': () => json(200, { data: teacher }),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    })
    renderAt('/teacher')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBeNull()
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(`${API}/auth/logout`, expect.objectContaining({ method: 'POST' })),
    )
  })
})
