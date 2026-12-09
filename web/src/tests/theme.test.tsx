/// <reference types="node" />
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../types/user'
import { json, mockApi, noContent, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian', theme: null }
const shown = () => document.documentElement.dataset.theme
const account = (user: User) => ({ ...signInAs(user), 'GET /me/sessions': () => json(200, { data: [] }) })

/** A device whose own setting is light or dark, and can change. */
function stubDevice(dark: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', () => query)
  return (next: boolean) =>
    act(() => {
      query.matches = next
      listeners.forEach((listener) => listener())
    })
}

describe('light and dark', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme
  })

  it('follows the device until the account has a choice', async () => {
    const setDevice = stubDevice(true)
    mockApi(account(guardian))
    renderAt('/account')

    expect(await screen.findByRole('button', { name: 'Automatic' })).toHaveAttribute('aria-pressed', 'true')
    expect(shown()).toBe('dark')
    setDevice(false)
    expect(shown()).toBe('light')
  })

  it('saves a choice to the account and keeps it on this device after signing out', async () => {
    const setDevice = stubDevice(false)
    const fetchMock = mockApi({
      ...account(guardian),
      'PATCH /me': () => json(200, { data: { ...guardian, theme: 'dark' } }),
      'POST /auth/logout': () => noContent(),
    })
    const user = userEvent.setup()
    renderAt('/account')

    await user.click(await screen.findByRole('button', { name: 'Dark' }))
    await waitFor(() => expect(shown()).toBe('dark'))
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ theme: 'dark' })

    setDevice(true)
    setDevice(false)
    expect(shown()).toBe('dark')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(shown()).toBe('dark')
  })

  it("uses the account's choice, not the one left on this device by someone else", async () => {
    stubDevice(false)
    localStorage.setItem('carebridge.theme', 'dark')
    mockApi(account(guardian))
    renderAt('/account')

    expect(shown()).toBe('dark')
    await screen.findByRole('button', { name: 'Automatic' })
    expect(shown()).toBe('light')
    expect(localStorage.getItem('carebridge.theme')).toBeNull()
  })

  it('says so when the choice could not be saved, and does not switch', async () => {
    stubDevice(false)
    mockApi({ ...account(guardian), 'PATCH /me': () => json(500, { message: 'Server Error' }) })
    const user = userEvent.setup()
    renderAt('/account')

    await user.click(await screen.findByRole('button', { name: 'Dark' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(shown()).toBe('light')
  })

  it('index.html sets the same theme before the app starts', () => {
    const html = readFileSync(join(__dirname, '..', '..', 'index.html'), 'utf8')
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]
    const start = (saved: string | null, deviceIsDark: boolean) => {
      stubDevice(deviceIsDark)
      if (saved) localStorage.setItem('carebridge.theme', saved)
      else localStorage.removeItem('carebridge.theme')
      new Function(script)()
      return shown()
    }
    expect(start(null, true)).toBe('dark')
    expect(start(null, false)).toBe('light')
    expect(start('light', true)).toBe('light')
    expect(start('dark', false)).toBe('dark')
  })
})
