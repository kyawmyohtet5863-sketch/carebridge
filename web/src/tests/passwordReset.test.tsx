import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Guardian } from '../types/people'
import type { User } from '../types/user'
import { adminUser, json, mockApi, noContent, renderAt, signInAs } from './helpers'

const one: Guardian = { id: 'g-1', name: 'Demo Guardian One', email: 'one@example.test', phone: null, is_active: true }
const two: Guardian = { id: 'g-2', name: 'Demo Guardian Two', email: 'two@example.test', phone: null, is_active: true }
const gone: Guardian = { id: 'g-3', name: 'Former Guardian', email: 'three@example.test', phone: null, is_active: false }
const list = { data: [one, two, gone], meta: { current_page: 1, last_page: 1, per_page: 25, total: 3 } }

describe('setting a new password for someone', () => {
  it('asks how they were checked, then shows the temporary password once', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /guardians?page=1': () => json(200, list),
      'POST /accounts/g-1/password-reset': () => json(200, { data: { password: 'kqmt-7w3x-9phd' } }),
    })
    const user = userEvent.setup()
    renderAt('/admin/guardians')

    await user.click(await screen.findByRole('button', { name: 'Set a new password for Demo Guardian One' }))
    expect(screen.getByRole('heading', { name: 'Set a new password for Demo Guardian One' })).toHaveFocus()
    await user.type(screen.getByLabelText('How did you check who is asking?'), 'Called the number on file.')
    await user.click(screen.getByRole('button', { name: 'Create temporary password' }))

    expect(await screen.findByText('kqmt-7w3x-9phd')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Temporary password for Demo Guardian One' })).toHaveFocus()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(post[1]?.body))).toEqual({ reason: 'Called the number on file.' })

    // One person's password is never shown under another person's name.
    await user.click(screen.getByRole('button', { name: 'Set a new password for Demo Guardian Two' }))
    expect(screen.queryByText('kqmt-7w3x-9phd')).not.toBeInTheDocument()
    expect(screen.getByLabelText('How did you check who is asking?')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('How did you check who is asking?')).not.toBeInTheDocument()
  })

  it('is not offered for a deactivated account', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /guardians?page=1': () => json(200, list) })
    renderAt('/admin/guardians')
    const row = (await screen.findByText('Former Guardian')).closest('tr')!
    expect(within(row).getByRole('button', { name: 'Reactivate Former Guardian' })).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /new password/ })).not.toBeInTheDocument()
  })
})

describe('signing in with a temporary password', () => {
  const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'one@example.test', role: 'guardian', must_change_password: true }

  it('asks for an own password before anything else, then opens the page', async () => {
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: [] }),
      'PUT /me/password': () => noContent(),
    })
    const user = userEvent.setup()
    renderAt('/parent')

    expect(await screen.findByRole('heading', { name: 'Choose your own password' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/my/children'))).toBe(false)
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Temporary password from the school'), 'kqmt-7w3x-9phd')
    await user.type(screen.getByLabelText('New password'), 'my own password')
    await user.type(screen.getByLabelText('New password again'), 'my own password')
    await user.click(screen.getByRole('button', { name: 'Save my password' }))

    expect(await screen.findByRole('heading', { name: 'My children' })).toBeInTheDocument()
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/my/children'))).toBe(true))
  })

  it('also stands in front of the account page', async () => {
    mockApi(signInAs(guardian))
    renderAt('/account')
    expect(await screen.findByRole('heading', { name: 'Choose your own password' })).toBeInTheDocument()
  })
})

it('tells people on the sign-in page whom to ask', async () => {
  mockApi({})
  renderAt('/login')
  expect(await screen.findByText(/Ask the school office to set a new one/)).toBeInTheDocument()
})
