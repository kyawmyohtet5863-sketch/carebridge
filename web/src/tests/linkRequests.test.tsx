import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AcademicYear, Section } from '../types/academic'
import type { LinkRequest, MyLinkRequest } from '../types/links'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const section7A: Section = { id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 }, academic_year: year }

const guardianUser: User = { id: 'u-g3', name: 'Demo Guardian Three', email: 'g3@example.test', role: 'guardian' }

const posts = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([url, init]) => ({ url: String(url).replace('http://api.test/api/v1', ''), body: JSON.parse(String(init!.body ?? 'null')) }))

const pendingRequest: MyLinkRequest = {
  id: 'lr-1',
  status: 'pending',
  student_number: 'S-0002',
  student_name: 'Demo Student Two',
  date_of_birth: null,
  relationship: 'aunt',
  note: null,
  submitted_at: '2026-12-01T09:00:00+00:00',
  decided_at: null,
  message: 'The school is checking this request. The child appears in your list once it is approved.',
}

describe('guardian: add a child', () => {
  it('sends a request and explains that the school checks it first', async () => {
    const fetchMock = mockApi({
      ...signInAs(guardianUser),
      'GET /my/link-requests': () => json(200, { data: [] }),
      'POST /my/link-requests': () => json(201, { data: pendingRequest }),
    })
    renderAt('/parent/add-child')
    const user = userEvent.setup()

    expect(await screen.findByText(/checks that you are the child's parent or guardian/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Student number'), 'S-0002')
    await user.type(screen.getByLabelText("Child's full name"), 'Demo Student Two')
    await user.type(screen.getByLabelText("You are the child's…"), 'aunt')
    await user.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Request sent. The school will check it.')
    expect(posts(fetchMock)).toEqual([
      {
        url: '/my/link-requests',
        body: { student_number: 'S-0002', student_name: 'Demo Student Two', date_of_birth: null, relationship: 'aunt', note: null },
      },
    ])
  })

  it('lists requests with their status and withdraws a pending one', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const rejected: MyLinkRequest = {
      ...pendingRequest,
      id: 'lr-2',
      status: 'rejected',
      student_name: 'Demo Student Four',
      message: 'The school could not confirm this request. Please contact the school office.',
    }
    const fetchMock = mockApi({
      ...signInAs(guardianUser),
      'GET /my/link-requests': () => json(200, { data: [pendingRequest, rejected] }),
      'POST /my/link-requests/lr-1/withdraw': () => json(200, { data: { ...pendingRequest, status: 'withdrawn' } }),
    })
    renderAt('/parent/add-child')

    expect(await screen.findByText('Waiting for the school')).toBeInTheDocument()
    expect(screen.getByText('Not confirmed')).toBeInTheDocument()
    expect(screen.getByText(/Please contact the school office/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Withdraw request for Demo Student Four' })).not.toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Withdraw request for Demo Student Two' }))
    await waitFor(() => expect(posts(fetchMock).map((p) => p.url)).toEqual(['/my/link-requests/lr-1/withdraw']))
  })

  it('points a guardian with no children to the request page', async () => {
    mockApi({ ...signInAs(guardianUser), 'GET /my/children': () => json(200, { data: [] }) })
    renderAt('/parent')

    expect(await screen.findByRole('link', { name: 'Ask the school to add your child' })).toHaveAttribute('href', '/parent/add-child')
  })
})

describe('school: verifying requests', () => {
  const matched: LinkRequest = {
    id: 'lr-1',
    status: 'pending',
    submitted_at: '2026-12-01T09:00:00+00:00',
    guardian: { id: 'u-g3', name: 'Demo Guardian Three', email: 'g3@example.test', phone: null, is_active: true },
    claim: { student_number: 'S-0002', student_name: 'Demo Student 2', date_of_birth: null, relationship: 'aunt', note: 'Tuesdays.' },
    student: { id: 'stu-2', student_number: 'S-0002', name: 'Demo Student Two', date_of_birth: null, section: section7A },
    checks: { name_matches: false, date_of_birth_matches: null },
    decision: null,
  }
  const unmatched: LinkRequest = {
    ...matched,
    id: 'lr-9',
    claim: { ...matched.claim, student_number: 'S-0099', student_name: 'Demo Student Nine' },
    student: null,
    checks: { name_matches: null, date_of_birth_matches: null },
  }

  it('lists waiting requests next to the school record', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /link-requests?status=pending&per_page=100': () => json(200, { data: [matched, unmatched] }),
    })
    renderAt('/admin/link-requests')

    expect(await screen.findByText('No student with this number')).toBeInTheDocument()
    expect(screen.getByText('Demo Student Two, Grade 7 A (2026-2027)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review request from Demo Guardian Three for Demo Student 2' })).toHaveAttribute(
      'href',
      '/admin/link-requests/lr-1',
    )
  })

  it('compares the claim, previews the result, and approves with a method and a reason', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /link-requests/lr-1': () => json(200, { data: matched }),
      'POST /link-requests/lr-1/approve': () => json(200, { data: { request: { ...matched, status: 'approved' } } }),
    })
    renderAt('/admin/link-requests/lr-1')
    const user = userEvent.setup()

    const table = await screen.findByRole('table', { name: 'What the family says compared with the school record' })
    expect(within(table).getByText('Demo Student Two (differs)')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('How did you check?'), 'in_person')
    await user.type(screen.getByLabelText('Evidence (only verifiers see this)'), 'ID checked')
    await user.type(screen.getByLabelText('Why you are approving (the family does not see this)'), 'Named emergency contact.')
    expect(screen.getByRole('note')).toHaveTextContent(
      'Demo Guardian Three will see published reports and attendance for Demo Student Two (Grade 7 A (2026-2027)) until the link is removed. Checked by: identity checked in person.',
    )
    await user.click(screen.getByRole('button', { name: 'Approve and link' }))

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(posts(fetchMock)[0]).toEqual({
      url: '/link-requests/lr-1/approve',
      body: {
        student_id: null,
        verification_method: 'in_person',
        evidence_note: 'ID checked',
        reason: 'Named emergency contact.',
        relationship: 'aunt',
        expires_at: null,
      },
    })
  })

  it('needs the right student found before approving an unmatched request', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /link-requests/lr-9': () => json(200, { data: unmatched }),
      'GET /link-requests/lr-9/lookup?student_number=S-0005': () =>
        json(200, { data: { id: 'stu-5', student_number: 'S-0005', name: 'Demo Student Five', date_of_birth: null, section: null } }),
      'POST /link-requests/lr-9/approve': () => json(200, { data: {} }),
    })
    renderAt('/admin/link-requests/lr-9')
    const user = userEvent.setup()

    expect(await screen.findByRole('note')).toHaveTextContent('No student matches this request.')
    expect(screen.getByRole('button', { name: 'Approve and link' })).toBeDisabled()

    await user.type(screen.getByLabelText('Find the student by number'), 'S-0005')
    await user.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText(/will see published reports and attendance for Demo Student Five/)).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('How did you check?'), 'signed_form')
    await user.type(screen.getByLabelText('Why you are approving (the family does not see this)'), 'Signed by the father.')
    await user.click(screen.getByRole('button', { name: 'Approve and link' }))

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(posts(fetchMock)[0].body).toMatchObject({ student_id: 'stu-5', verification_method: 'signed_form' })
  })

  it('rejects with a reason the family does not see', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /link-requests/lr-1': () => json(200, { data: matched }),
      'POST /link-requests/lr-1/reject': () => json(200, { data: { ...matched, status: 'rejected' } }),
    })
    renderAt('/admin/link-requests/lr-1')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Reason (the family does not see this)'), 'Mother objects.')
    await user.click(screen.getByRole('button', { name: 'Reject request' }))

    await waitFor(() => expect(posts(fetchMock)).toEqual([{ url: '/link-requests/lr-1/reject', body: { reason: 'Mother objects.' } }]))
  })

  it('shows the queue to a section verifier and the waiting count on the overview', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'guardian_links.verify': [1] })),
      'GET /overview': () =>
        json(200, { data: { link_requests: { waiting: 2, oldest_at: '2026-12-01T09:00:00+00:00' }, family_requests: null, support: null, reports: null } }),
    })
    renderAt('/admin')

    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).getByRole('link', { name: 'Guardian link requests' })).toBeInTheDocument()
    expect(await screen.findByText('2 families are waiting for you to confirm a guardian link.')).toBeInTheDocument()
  })
})
