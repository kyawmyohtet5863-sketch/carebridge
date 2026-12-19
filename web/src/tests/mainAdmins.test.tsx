import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { MainAdmin } from '../types/access'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const me: MainAdmin = { id: adminUser.id, name: 'Demo Admin', email: 'admin@example.test', is_active: true }
const other: MainAdmin = { id: 'u-2', name: 'Demo Deputy', email: 'deputy@example.test', is_active: true }
const wrong = () =>
  json(422, {
    message: 'This is not your current password.',
    code: 'validation_failed',
    errors: { current_password: ['This is not your current password.'] },
    error_codes: { current_password: ['current_password'] },
  })
const bodyOf = (fetchMock: ReturnType<typeof mockApi>, method: string) =>
  JSON.parse(String(fetchMock.mock.calls.filter(([, init]) => init?.method === method).at(-1)?.[1]?.body))

describe('main admins', () => {
  it('warns when there is only one, and adds another with a reason and the own password', async () => {
    let admins = [me]
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /main-admins': () => json(200, { data: admins }),
      'POST /main-admins': () => {
        admins = [me, other]
        return json(201, { data: other })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/main-admins')

    expect(await screen.findByText(/only Main Admin/)).toBeInTheDocument()
    const own = screen.getByText('Demo Admin (you)').closest('tr')!
    expect(within(own).queryByRole('button')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Name'), 'Demo Deputy')
    await user.type(screen.getByLabelText('Email'), 'deputy@example.test')
    await user.type(screen.getByLabelText('First password'), 'first-password')
    await user.type(screen.getByLabelText('Reason'), 'Deputy head.')
    await user.type(screen.getByLabelText('Your own password, to confirm it is you'), 'password')
    await user.click(screen.getByRole('button', { name: 'Add a Main Admin' }))

    expect(await screen.findByText('Demo Deputy is now a Main Admin.')).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST')).toEqual({
      name: 'Demo Deputy', email: 'deputy@example.test', password: 'first-password', reason: 'Deputy head.', current_password: 'password',
    })
    await waitFor(() => expect(screen.queryByText(/only Main Admin/)).not.toBeInTheDocument())
  })

  it('deactivates another one, after a wrong password', async () => {
    let attempts = 0
    let admins = [me, other]
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /main-admins': () => json(200, { data: admins }),
      'PATCH /main-admins/u-2': () => {
        if (attempts++ === 0) return wrong()
        admins = [me, { ...other, is_active: false }]
        return json(200, { data: admins[1] })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/main-admins')

    await user.click(await screen.findByRole('button', { name: 'Deactivate Demo Deputy' }))
    const panel = within(screen.getByRole('form', { name: 'Deactivate Demo Deputy' }))
    await user.type(panel.getByLabelText('Reason'), 'Left the school.')
    await user.type(panel.getByLabelText(/Your own password/), 'wrong')
    await user.click(panel.getByRole('button', { name: 'Deactivate account' }))
    expect(await panel.findByText('This is not your current password.')).toBeInTheDocument()
    expect(panel.getByLabelText(/Your own password/)).toHaveValue('')

    await user.type(panel.getByLabelText(/Your own password/), 'password')
    await user.click(panel.getByRole('button', { name: 'Deactivate account' }))
    expect(await screen.findByRole('button', { name: 'Reactivate Demo Deputy' })).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'PATCH')).toEqual({ is_active: false, reason: 'Left the school.', current_password: 'password' })
  })

  it('sets a new password for another one, with the own password', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /main-admins': () => json(200, { data: [me, other] }),
      'POST /main-admins/u-2/password-reset': () => json(200, { data: { password: 'kqmt-7w3x-9phd' } }),
    })
    const user = userEvent.setup()
    renderAt('/admin/main-admins')

    await user.click(await screen.findByRole('button', { name: 'Set a new password for Demo Deputy' }))
    const panel = within(screen.getByRole('region', { name: 'Set a new password for Demo Deputy' }))
    await user.type(panel.getByLabelText('How did you check who is asking?'), 'Met at the office.')
    await user.type(panel.getByLabelText(/Your own password/), 'password')
    await user.click(panel.getByRole('button', { name: 'Create temporary password' }))
    expect(await screen.findByText('kqmt-7w3x-9phd')).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST')).toEqual({ reason: 'Met at the office.', current_password: 'password' })
  })

  it('is not open to a Sub-admin', async () => {
    const fetchMock = mockApi({ ...signInAs(subAdminUser({ 'students.manage': 'school' })) })
    renderAt('/admin/main-admins')
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await screen.findByRole('navigation', { name: 'Administration' })
    expect(screen.queryByRole('link', { name: 'Main Admins' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url.includes('/main-admins'))).toBe(false)
  })
})
