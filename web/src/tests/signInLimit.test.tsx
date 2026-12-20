import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../types/user'
import { json, mockApi, noContent, renderAt } from './helpers'

const guardian: User = { id: 'u-2', name: 'Demo Guardian', email: 'guardian@example.test', role: 'guardian' }
const MINUTE = 60_000
const ended = 'Your sign-in has ended. Please sign in again.'

describe('the sign-in time limit', () => {
  let clock: number

  beforeEach(() => {
    // Only the timer and the clock are fake: findBy still needs real timeouts.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    clock = 1_800_000_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const pass = (minutes: number) =>
    act(async () => {
      clock += minutes * MINUTE
      await vi.advanceTimersByTimeAsync(30_000)
    })

  /** A page opened with a stored sign-in of two hours. */
  async function openPage() {
    localStorage.setItem('carebridge.token', 'stored-token')
    const fetchMock = mockApi({
      'GET /me': () => json(200, { data: guardian, session: { idle_minutes: 120 } }),
      'GET /my/children': () => json(200, { data: [] }),
      'POST /auth/logout': noContent,
    })
    renderAt('/parent')
    expect(await screen.findByRole('heading', { name: 'My children' })).toBeInTheDocument()
    // Counting has started; moving the clock before that would not count as time without use.
    await waitFor(() => expect(localStorage.getItem('carebridge.lastActive')).toBe(String(clock)))
    const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url.endsWith(path)).length
    return { calls }
  }

  it('closes a page nobody used for two hours, and says why', async () => {
    const { calls } = await openPage()

    await pass(119)
    expect(screen.getByRole('heading', { name: 'My children' })).toBeInTheDocument()

    await pass(1)
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText(ended)).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBeNull()
    await waitFor(() => expect(calls('/auth/logout')).toBe(1))
  })

  it('does not let the first touch after a long break keep the page open', async () => {
    await openPage()

    clock += 121 * MINUTE // The computer slept, so no timer ran.
    fireEvent.pointerDown(document.body)

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('stays open while someone works, and tells the server so', async () => {
    const { calls } = await openPage()
    expect(calls('/me')).toBe(1)

    for (let i = 0; i < 5; i++) {
      await pass(40)
      fireEvent.keyDown(document.body, { key: 'a' })
    }
    await pass(1)

    expect(screen.getByRole('heading', { name: 'My children' })).toBeInTheDocument()
    expect(calls('/me')).toBe(6)
  })

  it('counts use in another tab', async () => {
    await openPage()

    await pass(100)
    localStorage.setItem('carebridge.lastActive', String(clock))
    await pass(100)

    expect(screen.getByRole('heading', { name: 'My children' })).toBeInTheDocument()
  })

  it('closes when another tab signs out, without touching a newer sign-in', async () => {
    await openPage()

    localStorage.setItem('carebridge.token', 'newer-token')
    fireEvent(window, new StorageEvent('storage', { key: 'carebridge.token', newValue: 'newer-token' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.token')).toBe('newer-token')
  })
})

describe('"Keep me signed in"', () => {
  it.each([false, true])('is sent to the server as chosen: %s', async (remember) => {
    const fetchMock = mockApi({
      'POST /auth/login': () => json(200, { data: { token: 't', user: guardian }, session: { idle_minutes: 120 } }),
      'GET /my/children': () => json(200, { data: [] }),
    })
    renderAt('/login')
    const user = userEvent.setup()

    const box = screen.getByRole('checkbox', { name: 'Keep me signed in' })
    expect(box).not.toBeChecked()
    expect(box).toHaveAccessibleDescription('Only on your own phone or computer, never on a shared one.')
    if (remember) await user.click(box)
    await user.type(screen.getByLabelText('Email'), guardian.email)
    await user.type(screen.getByLabelText('Password'), 'password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'My children' })).toBeInTheDocument()
    const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
    expect(JSON.parse(init!.body as string).remember).toBe(remember)
  })

  it('says nothing about an ended sign-in after pressing Sign out, even when the server had ended it', async () => {
    localStorage.setItem('carebridge.token', 'stored-token')
    mockApi({
      'GET /me': () => json(200, { data: guardian }),
      'GET /my/children': () => json(200, { data: [] }),
      'POST /auth/logout': () => json(401, { message: 'Unauthenticated.' }),
    })
    renderAt('/parent')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    await act(async () => {})
    expect(screen.queryByText(ended)).not.toBeInTheDocument()
  })
})
