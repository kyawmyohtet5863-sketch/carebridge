import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AcademicYear, SchoolClass, Section, Subject } from '../types/academic'
import type { TeacherAssignment } from '../types/assignments'
import type { Teacher } from '../types/people'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }
const math: Subject = { id: 1, code: 'MATH', name: 'Mathematics' }
const english: Subject = { id: 2, code: 'ENG', name: 'English' }

const mathTeacher: Teacher = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', staff_number: 'T-1', is_active: true }
const formerTeacher: Teacher = { id: 't-9', name: 'Former Teacher', email: 'f@example.test', staff_number: null, is_active: false }

const assignment: TeacherAssignment = {
  id: 10,
  is_active: true,
  teacher: { id: 't-1', name: 'Demo Math Teacher' },
  section: section7A,
  subject: math,
  student_count: null,
}

const methodCalls = (fetchMock: ReturnType<typeof mockApi>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method)

function adminApi(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...signInAs(adminUser),
    'GET /teacher-assignments': () => json(200, { data: [assignment] }),
    'GET /teachers': () => json(200, { data: [mathTeacher, formerTeacher] }),
    'GET /sections': () => json(200, { data: [section7A] }),
    'GET /subjects': () => json(200, { data: [math, english] }),
    ...extra,
  })
}

describe('teacher assignments page', () => {
  it('lists assignments and offers only active teachers to assign', async () => {
    adminApi()
    renderAt('/admin/assignments')

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Grade 7 A (2026-2027)')).toBeInTheDocument()
    expect(within(table).getByText('Demo Math Teacher')).toBeInTheDocument()

    const teacherPicker = screen.getByLabelText('Teacher')
    await waitFor(() => expect(within(teacherPicker).getByRole('option', { name: 'Demo Math Teacher' })).toBeInTheDocument())
    expect(within(teacherPicker).queryByRole('option', { name: 'Former Teacher' })).not.toBeInTheDocument()
  })

  it('assigns a teacher and keeps teacher and section selected for the next subject', async () => {
    const fetchMock = adminApi({
      'POST /teacher-assignments': () => json(201, { data: { ...assignment, id: 11, subject: english } }),
    })
    renderAt('/admin/assignments')
    const user = userEvent.setup()

    await waitFor(() =>
      expect(within(screen.getByLabelText('Teacher')).getByRole('option', { name: 'Demo Math Teacher' })).toBeInTheDocument(),
    )
    await user.selectOptions(screen.getByLabelText('Teacher'), 't-1')
    await user.selectOptions(screen.getByLabelText('Section'), '1')
    await user.selectOptions(screen.getByLabelText('Subject'), '2')
    await user.click(screen.getByRole('button', { name: 'Assign' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(methodCalls(fetchMock, 'POST')[0][1]!.body as string)).toEqual({
      teacher_id: 't-1',
      section_id: 1,
      subject_id: 2,
    })
    await waitFor(() => expect(screen.getByLabelText('Subject')).toHaveValue(''))
    expect(screen.getByLabelText('Teacher')).toHaveValue('t-1')
    expect(screen.getByLabelText('Section')).toHaveValue('1')
  })

  it('shows a duplicate assignment error under the subject field', async () => {
    adminApi({
      'POST /teacher-assignments': () =>
        json(422, {
          message: 'This teacher is already assigned to this subject in this section.',
          errors: { subject_id: ['This teacher is already assigned to this subject in this section.'] },
        }),
    })
    renderAt('/admin/assignments')
    const user = userEvent.setup()

    await waitFor(() =>
      expect(within(screen.getByLabelText('Teacher')).getByRole('option', { name: 'Demo Math Teacher' })).toBeInTheDocument(),
    )
    await user.selectOptions(screen.getByLabelText('Teacher'), 't-1')
    await user.selectOptions(screen.getByLabelText('Section'), '1')
    await user.selectOptions(screen.getByLabelText('Subject'), '1')
    await user.click(screen.getByRole('button', { name: 'Assign' }))

    expect(await screen.findByLabelText('Subject')).toHaveAccessibleDescription(
      'This teacher is already assigned to this subject in this section.',
    )
  })

  it('deactivates an assignment', async () => {
    const fetchMock = adminApi({
      'PATCH /teacher-assignments/10': () => json(200, { data: { ...assignment, is_active: false } }),
    })
    renderAt('/admin/assignments')

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Deactivate Demo Math Teacher Mathematics Grade 7 A' }))

    await waitFor(() => expect(methodCalls(fetchMock, 'PATCH')).toHaveLength(1))
    expect(JSON.parse(methodCalls(fetchMock, 'PATCH')[0][1]!.body as string)).toEqual({ is_active: false })
  })

  it('filters by teacher', async () => {
    const fetchMock = adminApi({
      'GET /teacher-assignments?teacher_id=t-1': () => json(200, { data: [assignment] }),
    })
    renderAt('/admin/assignments')

    await waitFor(() => expect(screen.getAllByRole('option', { name: 'Former Teacher' }).length).toBeGreaterThan(0))
    await userEvent.setup().selectOptions(screen.getByLabelText('Show assignments for'), 't-1')

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/teacher-assignments?teacher_id=t-1'))).toBe(true),
    )
  })
})

describe('teacher home page', () => {
  const teacherUser: User = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }

  it('shows the teacher their classes with student counts', async () => {
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () =>
        json(200, {
          data: [
            { ...assignment, teacher: undefined, student_count: 2 },
            { ...assignment, id: 11, teacher: undefined, subject: english, student_count: 1 },
          ],
        }),
    })
    renderAt('/teacher')

    const cards = await screen.findAllByRole('listitem')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]).getByRole('heading', { name: 'Grade 7 A' })).toBeInTheDocument()
    expect(within(cards[0]).getByText('Mathematics')).toBeInTheDocument()
    expect(within(cards[0]).getByText('2 students')).toBeInTheDocument()
    expect(within(cards[1]).getByText('1 student')).toBeInTheDocument()
  })

  it('tells a teacher with no assignments to contact the administrator', async () => {
    mockApi({ ...signInAs(teacherUser), 'GET /my/assignments': () => json(200, { data: [] }) })
    renderAt('/teacher')

    expect(await screen.findByText(/You have no class assignments yet/)).toBeInTheDocument()
  })
})
