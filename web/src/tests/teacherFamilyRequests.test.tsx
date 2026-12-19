import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FamilyRequest } from '../types/requests'
import type { TeacherToday } from '../types/today'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs } from './helpers'

const teacherUser: User = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }

const handed: FamilyRequest = {
  id: 'r-1',
  student: { id: 's-1', student_number: 'S-0001', name: 'Demo Student One', section: null },
  guardian: { name: 'Demo Guardian One' },
  type: 'conversation',
  topic: 'report',
  related_on: null,
  details: 'Why is the mark low?',
  status: 'in_progress',
  submitted_at: '2026-12-07T09:00:00+00:00',
  owner: 'Demo Math Teacher',
  owner_is_teacher: true,
  is_mine: true,
  outcome: null,
  response: null,
  resolved_at: null,
  outcomes: ['arranged', 'declined'],
}

const bodyOf = (fetchMock: ReturnType<typeof mockApi>, path: string) => {
  const call = fetchMock.mock.calls.find(([url, init]) => init?.method === 'POST' && url.endsWith(path))
  return call?.[1]?.body ? JSON.parse(String(call[1].body)) : {}
}

describe('family requests: teacher', () => {
  it('shows a Today task when requests are waiting', async () => {
    const today: TeacherToday = { date: '2026-12-08', day_off: null, covers: [], attendance: [], marks: [], reports: [], family_requests: 2 }
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [] }),
      'GET /my/today': () => json(200, { data: today }),
    })
    renderAt('/teacher')

    const list = await screen.findByRole('list', { name: 'Today' })
    expect(within(list).getByText('2 family requests are waiting for your answer.')).toBeInTheDocument()
    expect(within(list).getByRole('link', { name: 'Answer' })).toHaveAttribute('href', '/teacher/requests')
  })

  it('lists handed requests and switches to answered ones', async () => {
    const fetchMock = mockApi({
      ...signInAs(teacherUser),
      'GET /my/family-requests?status=open&page=1': () => json(200, { data: [handed], meta: { current_page: 1, last_page: 1, total: 1 } }),
      'GET /my/family-requests?status=resolved&page=1': () => json(200, { data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    })
    const user = userEvent.setup()
    renderAt('/teacher/requests')

    expect(await screen.findByRole('link', { name: /Demo Guardian One/ })).toHaveAttribute('href', '/teacher/requests/r-1')
    await user.selectOptions(screen.getByLabelText('Show'), 'Answered')
    expect(await screen.findByText('You have not answered any requests yet.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/my/family-requests?status=resolved&page=1'))).toBe(true)
  })

  it('answers a handed request', async () => {
    let request = handed
    const fetchMock = mockApi({
      ...signInAs(teacherUser),
      'GET /my/family-requests/r-1': () => json(200, { data: request }),
      'POST /my/family-requests/r-1/resolve': () => {
        request = { ...request, status: 'resolved', outcome: 'arranged', response: 'Come on Friday.', resolved_at: handed.submitted_at }
        return json(200, { data: request })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/requests/r-1')

    expect(await screen.findByText(/The school handed this request to you/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Take/ })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Outcome'), 'Conversation arranged')
    await user.type(screen.getByLabelText('Response to the family'), 'Come on Friday.')
    await user.click(screen.getByRole('button', { name: 'Send answer' }))

    expect(await screen.findByText(/Answered by Demo Math Teacher/)).toBeInTheDocument()
    expect(bodyOf(fetchMock, '/resolve')).toEqual({ outcome: 'arranged', response: 'Come on Friday.' })
    expect(screen.queryByRole('button', { name: 'Hand back to the school' })).not.toBeInTheDocument()
  })

  it('hands a request back after asking', async () => {
    const fetchMock = mockApi({
      ...signInAs(teacherUser),
      'GET /my/family-requests/r-1': () => json(200, { data: handed }),
      'POST /my/family-requests/r-1/hand-back': () => json(200, { data: { ...handed, status: 'submitted', owner: null } }),
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const user = userEvent.setup()
    renderAt('/teacher/requests/r-1')

    const button = await screen.findByRole('button', { name: 'Hand back to the school' })
    await user.click(button)
    expect(confirm).toHaveBeenCalledWith('Hand this request back to the school, unanswered?')
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/hand-back'))).toBe(false)
    await user.click(button)
    expect(await screen.findByText('Handed back. The school will take it from here.')).toBeInTheDocument()
  })

  it('says when a request is no longer with the teacher', async () => {
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/family-requests/r-9': () => json(404, { message: 'Not found.' }),
    })
    renderAt('/teacher/requests/r-9')

    expect(await screen.findByText(/This request is not with you any more/)).toBeInTheDocument()
  })
})

describe('family requests: handing to a teacher', () => {
  const open: FamilyRequest = {
    ...handed,
    status: 'submitted',
    owner: null,
    owner_is_teacher: false,
    is_mine: false,
    teachers: [{ id: 't-1', name: 'Demo Math Teacher' }],
  }

  it('hands an open request to a teacher of the student', async () => {
    let request = open
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /family-requests/r-1': () => json(200, { data: request }),
      'POST /family-requests/r-1/assign': () => {
        request = { ...handed, is_mine: false, teachers: open.teachers }
        return json(200, { data: request })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/family-requests/r-1')

    await user.selectOptions(await screen.findByLabelText('Teacher'), 'Demo Math Teacher')
    await user.click(screen.getByRole('button', { name: 'Hand it over' }))

    expect(await screen.findByText('Handed to Demo Math Teacher, who teaches the student')).toBeInTheDocument()
    expect(bodyOf(fetchMock, '/assign')).toEqual({ teacher: 't-1' })
  })

  it('shows the reason when the teacher no longer teaches the student', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /family-requests/r-1': () => json(200, { data: open }),
      'POST /family-requests/r-1/assign': () =>
        json(422, {
          message: 'Choose a teacher who teaches this student now.',
          errors: { teacher: ['Choose a teacher who teaches this student now.'] },
          error_codes: { teacher: ['family_request_teacher_not_allowed'] },
        }),
    })
    const user = userEvent.setup()
    renderAt('/admin/family-requests/r-1')

    await user.selectOptions(await screen.findByLabelText('Teacher'), 'Demo Math Teacher')
    await user.click(screen.getByRole('button', { name: 'Hand it over' }))
    expect(await screen.findByText('Choose a teacher who teaches this student now.')).toBeInTheDocument()
  })
})
