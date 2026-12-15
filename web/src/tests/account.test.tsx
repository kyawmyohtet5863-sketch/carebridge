import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { deviceName } from '../features/auth/deviceName'
import type { User } from '../types/user'
import { adminUser, API, json, mockApi, noContent, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const session = (id: number, device: string, is_current = false) => ({
  id,
  device,
  is_current,
  signed_in_at: '2026-12-01T09:00:00+00:00',
  last_used_at: '2026-12-07T09:00:00+00:00',
})
const phone = session(1, 'Chrome, Android', true)
const laptop = session(2, 'Edge, Windows')
const old = session(3, 'web')

describe('my account', () => {
  it('opens from the header for every role', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /me/sessions': () => json(200, { data: [phone] }) })
    const user = userEvent.setup()
    renderAt('/admin')

    await user.click(await screen.findByRole('link', { name: /Demo Admin/ }))
    expect(await screen.findByRole('heading', { name: 'My account' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/admin')
  })

  it('sends guests to the sign-in page', async () => {
    mockApi({})
    renderAt('/account')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('changes the password, after showing what was wrong', async () => {
    let sessions = [phone, laptop]
    let attempts = 0
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /me/sessions': () => json(200, { data: sessions }),
      'PUT /me/password': () => {
        if (attempts++ === 0) {
          return json(422, {
            message: 'This is not your current password.',
            code: 'validation_failed',
            errors: { current_password: ['This is not your current password.'] },
            error_codes: { current_password: ['current_password'] },
          })
        }
        sessions = [phone]
        return noContent()
      },
    })
    const user = userEvent.setup()
    renderAt('/account')

    expect(await screen.findByText('Edge, Windows')).toBeInTheDocument()
    const current = screen.getByLabelText('Current password')
    await user.type(current, 'wrong')
    await user.type(screen.getByLabelText('New password'), 'a new one')
    await user.type(screen.getByLabelText('New password again'), 'a new one')
    await user.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText('This is not your current password.')).toBeInTheDocument()
    expect(current).toBeInvalid()

    await user.clear(current)
    await user.type(current, 'password')
    await user.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument()
    const last = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT').at(-1)!
    expect(JSON.parse(String(last[1]?.body))).toEqual({
      current_password: 'password',
      password: 'a new one',
      password_confirmation: 'a new one',
    })
    expect(current).toHaveValue('')
    expect(screen.getByLabelText('New password')).toHaveValue('')
    await waitFor(() => expect(screen.queryByText('Edge, Windows')).not.toBeInTheDocument())
  })

  it('signs out one other device, or all of them, after asking', async () => {
    let sessions = [phone, laptop, old, session(4, 'Firefox, Linux')]
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /me/sessions': () => json(200, { data: sessions }),
      'DELETE /me/sessions/2': () => {
        sessions = sessions.filter((s) => s.id !== 2)
        return noContent()
      },
      'DELETE /me/sessions': () => {
        sessions = [phone]
        return noContent()
      },
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/account')

    expect(await screen.findByText('Chrome, Android · this device')).toBeInTheDocument()
    expect(screen.getByText('Unknown browser')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out Chrome, Android' })).not.toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'Sign out Edge, Windows' })
    await user.click(button)
    expect(confirm).toHaveBeenCalledWith('Sign out Edge, Windows?')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
    await user.click(button)
    await waitFor(() => expect(screen.queryByText('Edge, Windows')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Sign out all other devices' }))
    await waitFor(() => expect(screen.queryByText('Firefox, Linux')).not.toBeInTheDocument())
    expect(fetchMock.mock.calls.filter(([, i]) => i?.method === 'DELETE').map(([url]) => url.replace(API, ''))).toEqual([
      '/me/sessions/2',
      '/me/sessions',
    ])
    expect(screen.getByText('Chrome, Android · this device')).toBeInTheDocument()
  })
})

describe('device names', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', 'Edge, Windows'],
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Chrome, Android'],
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36', 'Samsung Internet, Android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 'Safari, iPhone'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox, Mac'],
    ['something else', 'web'],
  ])('%s', (userAgent, name) => {
    expect(deviceName(userAgent)).toBe(name)
  })
})
