import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AccessGrant, CapabilityInfo, SubAdmin } from '../types/access'
import type { AcademicYear, Section } from '../types/academic'
import type { Student } from '../types/people'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7 = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }
const section7B: Section = { id: 2, name: 'B', class: grade7, academic_year: year }

/** Like the demo "Grade 7 A Office": students and attendance for 7A only. */
const office7A = subAdminUser({ 'students.manage': [1], 'attendance.correct': [1] })

const requested = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url).replace('http://api.test/api/v1', '')}`)

describe('Sub-admin view', () => {
  it('shows only the menu items they were granted', async () => {
    mockApi(signInAs(office7A))
    renderAt('/admin')

    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).getByRole('link', { name: 'Students' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Attendance' })).toBeInTheDocument()
    for (const hidden of ['Teachers', 'Parents and guardians', 'Teacher assignments', 'Sub-admin access', 'Monthly reports', 'Subjects']) {
      expect(within(nav).queryByRole('link', { name: hidden })).not.toBeInTheDocument()
    }
  })

  it('only offers the sections they hold', async () => {
    mockApi({ ...signInAs(office7A), 'GET /sections': () => json(200, { data: [section7A, section7B] }) })
    renderAt('/admin/attendance')

    await waitFor(() => expect(screen.getByRole('option', { name: 'Grade 7 A (2026-2027)' })).toBeInTheDocument())
    expect(screen.queryByRole('option', { name: 'Grade 7 B (2026-2027)' })).not.toBeInTheDocument()
  })

  it('blocks pages that were not granted without calling the API', async () => {
    const fetchMock = mockApi(signInAs(office7A))
    renderAt('/admin/teachers')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
    // Only what every page asks for: the account, and the school's branding.
    expect(requested(fetchMock).sort()).toEqual(['GET /me', 'GET /school'])
  })

  it('hides guardian links on a student and never loads the guardian list', async () => {
    const student: Student = {
      id: 's-1',
      student_number: 'S-0001',
      name: 'Demo Student One',
      date_of_birth: null,
      is_active: true,
      section: section7A,
      guardians: [],
    }
    const fetchMock = mockApi({
      ...signInAs(office7A),
      'GET /students/s-1': () => json(200, { data: student }),
      'GET /sections': () => json(200, { data: [section7A, section7B] }),
    })
    renderAt('/admin/students/s-1')

    expect(await screen.findByRole('heading', { name: 'Demo Student One' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Guardians' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('option', { name: 'Grade 7 A (2026-2027)' })).toBeInTheDocument())
    // Cannot move the student into a section they do not hold.
    expect(screen.queryByRole('option', { name: 'Grade 7 B (2026-2027)' })).not.toBeInTheDocument()
    expect(requested(fetchMock).some((r) => r.includes('/guardians'))).toBe(false)
  })
})

describe('Main Admin: Sub-admin access', () => {
  const capabilities: CapabilityInfo[] = [
    { value: 'attendance.correct', label: 'View and correct attendance', description: 'Any date in the academic year.', school_wide_only: false },
    { value: 'settings.academic', label: 'Change school structure', description: 'Years, classes…', school_wide_only: true },
  ]
  const studentsGrant: AccessGrant = {
    id: 1,
    capability: 'students.manage',
    capability_label: 'Manage students and enrollment',
    section: section7A,
    reason: 'Class office',
    expires_at: null,
    granted_by: 'Demo Admin',
    granted_at: '2026-12-01T09:00:00+00:00',
    revoked_at: null,
    revoked_by: null,
    revoke_reason: null,
    active: true,
  }
  const office: SubAdmin = { id: 'sa-1', name: 'Demo Grade 7 A Office', email: 'office@example.test', is_active: true, grants: [studentsGrant] }

  function adminApi(extra: Parameters<typeof mockApi>[0] = {}) {
    return mockApi({
      ...signInAs(adminUser),
      'GET /sub-admins': () => json(200, { data: [office] }),
      'GET /sub-admins/sa-1/grants': () => json(200, { data: [studentsGrant] }),
      'GET /access/capabilities': () => json(200, { data: capabilities }),
      'GET /sections': () => json(200, { data: [section7A, section7B] }),
      ...extra,
    })
  }

  it('lists Sub-admins with their current access', async () => {
    adminApi()
    renderAt('/admin/sub-admins')

    expect(await screen.findByText('Demo Grade 7 A Office')).toBeInTheDocument()
    expect(screen.getByText(/Manage students and enrollment/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage access for Demo Grade 7 A Office' })).toHaveAttribute('href', '/admin/sub-admins/sa-1')
  })

  it('shows the effective access before saving, then grants it with a reason', async () => {
    const fetchMock = adminApi({ 'POST /sub-admins/sa-1/grants': () => json(201, { data: studentsGrant }) })
    renderAt('/admin/sub-admins/sa-1')
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getByRole('option', { name: 'View and correct attendance' })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Access'), 'attendance.correct')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Grade 7 B (2026-2027)' })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Where'), '2')
    await user.type(screen.getByLabelText('Reason'), 'Covering for the 7B office.')

    const preview = screen.getByRole('note')
    expect(preview).toHaveTextContent('will be able to view and correct attendance for Grade 7 B (2026-2027) until you remove it')
    expect(preview).toHaveTextContent(
      'Access after saving: Manage students and enrollment (Grade 7 A (2026-2027)); View and correct attendance (Grade 7 B (2026-2027)).',
    )

    await user.click(screen.getByRole('button', { name: 'Give access' }))

    await waitFor(() =>
      expect(fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body).toBe(
        JSON.stringify({ capability: 'attendance.correct', section_id: 2, expires_at: null, reason: 'Covering for the 7B office.' }),
      ),
    )
  })

  it('only offers the whole school for school-wide capabilities', async () => {
    adminApi()
    renderAt('/admin/sub-admins/sa-1')
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getByRole('option', { name: 'Change school structure' })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Access'), 'settings.academic')

    expect(screen.getByLabelText('Where')).toBeDisabled()
    expect(screen.getByRole('note')).toHaveTextContent('for the whole school')
  })

  it('asks why before removing access', async () => {
    const fetchMock = adminApi({
      'POST /access-grants/1/revoke': () => json(200, { data: { ...studentsGrant, active: false } }),
    })
    renderAt('/admin/sub-admins/sa-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Remove Manage students and enrollment for Grade 7 A (2026-2027)' }))
    await user.type(screen.getByLabelText('Why is this access being removed?'), 'Term ended.')
    await user.click(screen.getByRole('button', { name: 'Remove access' }))

    await waitFor(() => expect(requested(fetchMock)).toContain('POST /access-grants/1/revoke'))
    const revoke = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/revoke'))!
    expect(JSON.parse(revoke[1]!.body as string)).toEqual({ reason: 'Term ended.' })
  })

  it('shows the Sub-admin access menu item to the Main Admin', async () => {
    mockApi(signInAs(adminUser))
    renderAt('/admin')

    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).getByRole('link', { name: 'Sub-admin access' })).toBeInTheDocument()
  })
})
