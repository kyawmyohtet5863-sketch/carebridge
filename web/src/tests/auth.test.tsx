import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { User } from '../types/user'
import { API, json, mockApi, noContent, renderAt } from './helpers'

const teacher: User = { id: 'u-1', name: 'Demo Teacher', email: 'teacher@example.test', role: 'teacher' }
const guardian: User = { id: 'u-2', name: 'Demo Guardian', email: 'guardian@example.test', role: 'guardian' }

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
      'GET /my/assignments': () => json(200, { data: [] }),
    })
    renderAt('/login')

    await fillLogin('teacher@example.test', 'password')

    expect(await screen.findByRole('heading', { name: 'My classes' })).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBe('token-123')
    const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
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
    const fetchMock = mockApi({
      'GET /me': () => json(200, { data: guardian }),
      'GET /my/children': () => json(200, { data: [] }),
    })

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
      'GET /my/assignments': () => json(200, { data: [] }),
      'POST /auth/logout': noContent,
    })
    renderAt('/teacher')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBeNull()
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(`${API}/auth/logout`, expect.objectContaining({ method: 'POST' })),
    )
  })

  it('opens the next person’s own home page, not the page the last person signed out from', async () => {
    const other: User = { id: 'u-3', name: 'Second Guardian', email: 'second@example.test', role: 'guardian' }
    localStorage.setItem('carebridge.token', 'stored-token')
    mockApi({
      'GET /me': () => json(200, { data: guardian }),
      'GET /my/children': () => json(200, { data: [] }),
      'GET /my/link-requests': () => json(200, { data: [] }),
      // The server is slow to answer; the next person does not wait for it.
      'POST /auth/logout': () => new Promise<Response>(() => {}),
      'POST /auth/login': () => json(200, { data: { token: 'token-2', user: other } }),
    })
    renderAt('/parent/add-child')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }))
    await fillLogin('second@example.test', 'password')

    expect(await screen.findByRole('heading', { name: 'My children' })).toBeInTheDocument()
  })

  it('returns the same person to their page after the session ends, but not someone else', async () => {
    const other: User = { id: 'u-3', name: 'Second Guardian', email: 'second@example.test', role: 'guardian' }
    for (const [next, heading] of [[guardian, 'Add a child'], [other, 'My children']] as const) {
      localStorage.setItem('carebridge.token', 'stored-token')
      mockApi({
        'GET /me': () => json(200, { data: guardian }),
        'GET /my/children': () => json(200, { data: [] }),
        'GET /my/link-requests': () =>
          localStorage.getItem('carebridge.token') === 'stored-token'
            ? json(401, { message: 'Unauthenticated.' })
            : json(200, { data: [] }),
        'POST /auth/login': () => json(200, { data: { token: 'token-2', user: next } }),
      })
      const view = renderAt('/parent/add-child')

      expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
      await fillLogin(next.email, 'password')
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      view.unmount()
      localStorage.clear()
    }
  })
})
