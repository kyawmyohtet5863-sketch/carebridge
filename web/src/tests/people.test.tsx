import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AcademicYear, SchoolClass, Section } from '../types/academic'
import type { GuardianLink } from '../types/links'
import type { Guardian, Student } from '../types/people'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }

const studentOne: Student = {
  id: 'stu-1',
  student_number: 'S-0001',
  name: 'Demo Student One',
  date_of_birth: '2013-05-10',
  is_active: true,
  section: section7A,
}
const guardianOne: Guardian = { id: 'g-1', name: 'Demo Guardian One', email: 'one@example.test', phone: null, is_active: true }
const guardianTwo: Guardian = { id: 'g-2', name: 'Demo Guardian Two', email: 'two@example.test', phone: '09-1', is_active: true }

const page = (data: unknown[], current = 1, last = 1) => ({
  data,
  meta: { current_page: current, last_page: last, per_page: 25, total: data.length + (last - 1) * 25 },
})

const methodCalls = (fetchMock: ReturnType<typeof mockApi>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method)

describe('students page', () => {
  it('lists students with their section and links to the detail page', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /students?page=1': () => json(200, page([studentOne])),
      'GET /sections': () => json(200, { data: [section7A] }),
    })
    renderAt('/admin/students')

    const link = await screen.findByRole('link', { name: 'Demo Student One' })
    expect(link).toHaveAttribute('href', '/admin/students/stu-1')
    expect(within(screen.getByRole('table')).getByText('Grade 7 A (2026-2027)')).toBeInTheDocument()
  })

  it('searches after the user stops typing and pages through results', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /students?page=1': () => json(200, page([studentOne], 1, 2)),
      'GET /students?page=2': () => json(200, page([{ ...studentOne, id: 'stu-26', name: 'Page Two Student' }], 2, 2)),
      'GET /students?page=1&q=one': () => json(200, page([studentOne])),
      'GET /sections': () => json(200, { data: [] }),
    })
    renderAt('/admin/students')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page Two Student')).toBeInTheDocument()

    // Searching goes back to page 1.
    await user.type(screen.getByRole('searchbox', { name: 'Search by name or number' }), 'one')
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/students?page=1&q=one'))).toBe(true),
    )
    expect(await screen.findByText('Demo Student One')).toBeInTheDocument()
  })

  it('adds a student in a section', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /students?page=1': () => json(200, page([])),
      'GET /sections': () => json(200, { data: [section7A] }),
      'POST /students': () => json(201, { data: studentOne }),
    })
    renderAt('/admin/students')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Student number'), 'S-0100')
    await user.type(screen.getByLabelText('Name'), 'New Student')
    await user.selectOptions(screen.getByLabelText('Section'), 'Grade 7 A (2026-2027)')
    await user.click(screen.getByRole('button', { name: 'Add student' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(methodCalls(fetchMock, 'POST')[0][1]!.body as string)).toEqual({
      student_number: 'S-0100',
      name: 'New Student',
      date_of_birth: null,
      section_id: 1,
    })
    expect(await screen.findByText('New Student was added.')).toBeInTheDocument()
    // Ready for the next student in the same section.
    expect(screen.getByLabelText('Name')).toHaveValue('')
    expect(screen.getByLabelText('Section')).toHaveValue('1')
  })
})

describe('student detail page', () => {
  const motherLink: GuardianLink = {
    id: 1,
    state: 'active',
    guardian: { id: 'g-1', name: 'Demo Guardian One', email: 'one@example.test', phone: null },
    relationship: 'mother',
    verification_method: 'enrollment_records',
    verification_method_label: 'Named on the enrollment records',
    verification_reason: 'Enrollment form',
    verified_by: 'Demo Admin',
    verified_at: '2026-11-02T09:00:00+00:00',
    expires_at: null,
    revoked_at: null,
    revoked_by: null,
    revoke_reason: null,
  }

  function detailApi(links: GuardianLink[], extra: Parameters<typeof mockApi>[0] = {}, user = adminUser) {
    return mockApi({
      ...signInAs(user),
      'GET /students/stu-1': () => json(200, { data: studentOne }),
      'GET /students/stu-1/guardian-links': () => json(200, { data: links }),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /guardians?per_page=100': () => json(200, page([guardianOne, guardianTwo])),
      ...extra,
    })
  }

  it('shows verified guardians, past links, and only offers unlinked guardians to link', async () => {
    const removed: GuardianLink = {
      ...motherLink,
      id: 2,
      state: 'revoked',
      guardian: { id: 'g-9', name: 'Former Guardian', email: 'f@example.test', phone: null },
      relationship: 'uncle',
      revoked_at: '2026-11-20T09:00:00+00:00',
      revoked_by: 'Demo Admin',
      revoke_reason: 'Court order.',
    }
    detailApi([motherLink, removed])
    renderAt('/admin/students/stu-1')

    expect(await screen.findByText('Demo Guardian One')).toBeInTheDocument()
    expect(screen.getByText(/Named on the enrollment records, by Demo Admin/)).toBeInTheDocument()
    expect(screen.getByText(/Former Guardian \(uncle\): removed by Demo Admin .* Reason: Court order\./)).toBeInTheDocument()

    const picker = screen.getByLabelText('Guardian')
    await waitFor(() => expect(within(picker).getByRole('option', { name: /Demo Guardian Two/ })).toBeInTheDocument())
    expect(within(picker).queryByRole('option', { name: /Demo Guardian One/ })).not.toBeInTheDocument()
  })

  it('links a guardian directly with how it was checked and why', async () => {
    const fetchMock = detailApi([], { 'POST /students/stu-1/guardians': () => json(200, { data: studentOne }) })
    renderAt('/admin/students/stu-1')
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getByRole('option', { name: /Demo Guardian Two/ })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Guardian'), 'g-2')
    await user.type(screen.getByLabelText('Relationship'), 'father')
    await user.selectOptions(screen.getByLabelText('How did you check?'), 'in_person')
    await user.type(screen.getByLabelText('Reason'), 'Met at the office.')
    await user.click(screen.getByRole('button', { name: 'Link guardian' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(methodCalls(fetchMock, 'POST')[0][1]!.body as string)).toEqual({
      guardian_id: 'g-2',
      relationship: 'father',
      verification_method: 'in_person',
      reason: 'Met at the office.',
    })
  })

  it('asks why before removing a guardian', async () => {
    const fetchMock = detailApi([motherLink], {
      'POST /students/stu-1/guardians/g-1/revoke': () => json(200, { data: { ...motherLink, state: 'revoked' } }),
    })
    renderAt('/admin/students/stu-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Remove Demo Guardian One' }))
    await user.type(screen.getByLabelText('Why should Demo Guardian One no longer see Demo Student One?'), 'Court order.')
    await user.click(screen.getByRole('button', { name: 'Remove guardian' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'POST')).toHaveLength(1))
    expect(String(methodCalls(fetchMock, 'POST')[0][0])).toContain('/students/stu-1/guardians/g-1/revoke')
    expect(JSON.parse(methodCalls(fetchMock, 'POST')[0][1]!.body as string)).toEqual({ reason: 'Court order.' })
  })

  it('lets a section verifier remove links but sends new guardians through requests', async () => {
    const verifier = subAdminUser({ 'students.manage': [1], 'guardian_links.verify': [1] })
    const fetchMock = detailApi([motherLink], {}, verifier)
    renderAt('/admin/students/stu-1')

    expect(await screen.findByRole('button', { name: 'Remove Demo Guardian One' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Guardian')).not.toBeInTheDocument()
    const hint = screen.getByText(/To add a guardian, review their request in/)
    expect(within(hint).getByRole('link', { name: 'Guardian link requests' })).toHaveAttribute('href', '/admin/link-requests')
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/guardians?'))).toBe(false)
  })

  it('explains why a student with records cannot be deleted', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    detailApi([], {
      'DELETE /students/stu-1': () =>
        json(409, { message: 'This student has attendance, results, or reports. Deactivate the student instead of deleting.' }),
    })
    renderAt('/admin/students/stu-1')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Delete student' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Deactivate the student instead')
  })

  it('shows "Student not found" for an unknown id', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /students/nope': () => json(404, { message: 'Not found.' }),
      'GET /sections': () => json(200, { data: [] }),
      'GET /guardians?per_page=100': () => json(200, page([])),
    })
    renderAt('/admin/students/nope')

    expect(await screen.findByRole('alert')).toHaveTextContent('Student not found.')
  })
})

describe('guardians page', () => {
  it('creates a guardian account', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /guardians?page=1': () => json(200, page([])),
      'POST /guardians': () => json(201, { data: guardianOne }),
    })
    renderAt('/admin/guardians')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Name'), 'New Guardian')
    await user.type(screen.getByLabelText('Email'), 'new@example.test')
    expect(screen.getByText(/chooses their own when they first sign in/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('First password'), 'first-password')
    await user.click(screen.getByRole('button', { name: 'Add guardian' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(methodCalls(fetchMock, 'POST')[0][1]!.body as string)).toEqual({
      name: 'New Guardian',
      email: 'new@example.test',
      phone: null,
      password: 'first-password',
    })
  })

  it('deactivates a guardian', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /guardians?page=1': () => json(200, page([guardianOne])),
      'PATCH /guardians/g-1': () => json(200, { data: { ...guardianOne, is_active: false } }),
    })
    renderAt('/admin/guardians')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Deactivate Demo Guardian One' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'PATCH')).toHaveLength(1))
    expect(JSON.parse(methodCalls(fetchMock, 'PATCH')[0][1]!.body as string)).toEqual({ is_active: false })
  })
})
