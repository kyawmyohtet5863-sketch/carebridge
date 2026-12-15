import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Child } from '../types/parent'
import type { FamilyRequest, MyFamilyRequest } from '../types/requests'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const child = (id: string, name: string): Child => ({
  id,
  name,
  student_number: 'S-0001',
  relationship: 'mother',
  is_active: true,
  section: null,
  published_reports_count: 0,
  new_reports_count: 0,
  next_steps: [],
  goals_to_answer: 0,
  new_entries: 0,
  new_answers: 0,
})

const mine: MyFamilyRequest = {
  id: 'r-1',
  student: { id: 's-1', name: 'Demo Student One' },
  type: 'correction',
  topic: 'attendance',
  related_on: '2026-12-03',
  details: 'She was at school.',
  status: 'submitted',
  submitted_at: '2026-12-07T09:00:00+00:00',
  owner: null,
  outcome: null,
  response: null,
  resolved_at: null,
}
const received: FamilyRequest = {
  ...mine,
  student: { id: 's-1', student_number: 'S-0001', name: 'Demo Student One', section: null },
  guardian: { name: 'Demo Guardian One' },
  is_mine: false,
  owner_is_teacher: false,
  outcomes: ['corrected', 'declined'],
}

const bodyOf = (fetchMock: ReturnType<typeof mockApi>, path: string) => {
  const call = fetchMock.mock.calls.find(([url, init]) => init?.method === 'POST' && url.endsWith(path))
  return JSON.parse(String(call?.[1]?.body))
}

describe('family requests: parent', () => {
  const children = [child('s-1', 'Demo Student One'), child('s-3', 'Demo Student Three')]

  it('sends a request from a link that fills in the child and topic', async () => {
    let items: MyFamilyRequest[] = []
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: children }),
      'GET /my/requests?page=1': () => json(200, { data: items }),
      'POST /my/children/s-1/requests': () => {
        items = [mine]
        return json(201, { data: mine })
      },
    })
    const user = userEvent.setup()
    renderAt('/parent/requests?child=s-1&topic=attendance')

    // No promise of a quick reply or a notification, and not for emergencies.
    expect(await screen.findByText(/you will not get a message when it answers/)).toBeInTheDocument()
    expect(screen.getByText(/do not use this form/)).toBeInTheDocument()
    expect(await screen.findByLabelText('Child')).toHaveValue('s-1')
    expect(screen.getByLabelText('What is it about?')).toHaveValue('attendance')
    await user.type(screen.getByLabelText('Date it concerns (optional)'), '2026-12-03')
    await user.type(screen.getByLabelText('What is wrong, and what should it say?'), 'She was at school.')
    await user.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByText('Nobody at the school has taken this request yet.')).toBeInTheDocument()
    expect(bodyOf(fetchMock, '/my/children/s-1/requests')).toEqual({
      type: 'correction',
      topic: 'attendance',
      details: 'She was at school.',
      related_on: '2026-12-03',
    })
  })

  it('shows the answer, and withdraws only open requests', async () => {
    let open: MyFamilyRequest = { ...mine, id: 'r-2', status: 'in_progress', owner: 'Demo Office' }
    const answered: MyFamilyRequest = {
      ...mine,
      status: 'resolved',
      owner: 'Demo Admin',
      outcome: 'declined',
      response: 'The register was checked with her teacher.',
      resolved_at: '2026-12-08T09:00:00+00:00',
    }
    mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: children }),
      'GET /my/requests?page=1': () => json(200, { data: [open, answered] }),
      'POST /my/requests/r-2/withdraw': () => {
        open = { ...open, status: 'withdrawn' }
        return json(200, { data: open })
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/parent/requests')

    expect(await screen.findByText('Handled by Demo Office')).toBeInTheDocument()
    expect(screen.getByText('The register was checked with her teacher.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Withdraw request' })) // only one: the open request
    expect(await screen.findByText('Withdrawn')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Withdraw request' })).not.toBeInTheDocument()
  })
})

describe('family requests: school', () => {
  it('lists open requests for a Sub-admin with the capability', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'requests.manage': [1] })),
      'GET /family-requests?status=open&page=1': () => json(200, { data: [received] }),
    })
    renderAt('/admin/family-requests')

    expect(
      await screen.findByRole('link', { name: 'Open the request from Demo Guardian One about Demo Student One' }),
    ).toHaveAttribute('href', '/admin/family-requests/r-1')
    expect(screen.getByRole('link', { name: 'Family requests' })).toBeInTheDocument()
  })

  it('is closed to a Sub-admin without the capability', async () => {
    mockApi(signInAs(subAdminUser({ 'attendance.correct': [1] })))
    renderAt('/admin/family-requests')

    expect(await screen.findByText(/You do not have access to this page/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Family requests' })).not.toBeInTheDocument()
  })

  it('takes a request, then answers it', async () => {
    let request = received
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /family-requests/r-1': () => json(200, { data: request }),
      'POST /family-requests/r-1/take': () => {
        request = { ...request, status: 'in_progress', owner: 'Demo Admin', is_mine: true }
        return json(200, { data: request })
      },
      'POST /family-requests/r-1/resolve': () => {
        request = { ...request, status: 'resolved', outcome: 'corrected', response: 'Now present.', resolved_at: mine.submitted_at }
        return json(200, { data: request })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/family-requests/r-1')

    await user.click(await screen.findByRole('button', { name: 'Take this request' }))
    expect(await screen.findByText(/Answering does not change the record/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Outcome'), 'Corrected')
    await user.type(screen.getByLabelText('Response to the family'), 'Now present.')
    await user.click(screen.getByRole('button', { name: 'Send answer' }))

    expect(await screen.findByText(/Answered by Demo Admin/)).toBeInTheDocument()
    expect(bodyOf(fetchMock, '/take')).toEqual({ take_over: false })
    expect(bodyOf(fetchMock, '/resolve')).toEqual({ outcome: 'corrected', response: 'Now present.' })
    expect(screen.queryByRole('button', { name: 'Send answer' })).not.toBeInTheDocument()
  })

  it('asks before taking over from someone else', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /family-requests/r-1': () => json(200, { data: { ...received, status: 'in_progress', owner: 'Demo Office' } }),
      'POST /family-requests/r-1/take': () => json(200, { data: received }),
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const user = userEvent.setup()
    renderAt('/admin/family-requests/r-1')

    const button = await screen.findByRole('button', { name: 'Take over' })
    await user.click(button)
    expect(confirm).toHaveBeenCalledWith('Demo Office is handling this request. Take it over?')
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/take'))).toBe(false)
    await user.click(button)
    expect(bodyOf(fetchMock, '/take')).toEqual({ take_over: true })
  })
})
