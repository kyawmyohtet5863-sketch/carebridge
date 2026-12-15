import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AcademicYear, SchoolClass, Section } from '../types/academic'
import type { TeacherAssignment } from '../types/assignments'
import type { AttendanceRegister, RegisterStudent } from '../types/attendance'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }
const teacherUser: User = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }

const assignment: TeacherAssignment = {
  id: 10,
  is_active: true,
  section: section7A,
  subject: { id: 1, code: 'MATH', name: 'Mathematics' },
  student_count: 2,
}

const blank = (id: string, name: string): RegisterStudent => ({
  id,
  student_number: id.toUpperCase(),
  name,
  status: null,
  remarks: null,
  recorded_by: null,
  recorded_at: null,
  version: null,
  needs_reason: false,
  locked: false, has_history: false,
})

const register = (overrides: Partial<AttendanceRegister> = {}): AttendanceRegister => ({
  section: section7A,
  date: '2026-11-10',
  today: '2026-11-10',
  day_off: null,
  editable: true,
  year_closed: false,
  students: [blank('s-1', 'Demo Student One'), blank('s-2', 'Demo Student Two')],
  ...overrides,
})

const postBodies = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => JSON.parse(init!.body as string))

function teacherApi(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...signInAs(teacherUser),
    'GET /my/assignments': () => json(200, { data: [assignment] }),
    'GET /attendance?section_id=1': () => json(200, { data: register() }),
    ...extra,
  })
}

describe('teacher attendance', () => {
  it('links each class card to its register', async () => {
    teacherApi()
    renderAt('/teacher')

    const link = await screen.findByRole('link', { name: 'Take attendance for Grade 7 A (Mathematics)' })
    expect(link).toHaveAttribute('href', '/teacher/attendance/1')
  })

  it('opens on the server date and lists every student as not marked', async () => {
    teacherApi()
    renderAt('/teacher/attendance/1')

    expect(await screen.findByRole('heading', { name: 'Attendance · Grade 7 A (2026-2027)' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Date')).toHaveValue('2026-11-10')
    expect(screen.getByText('2 of 2 students not marked yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
  })

  it('says why there is no attendance to take on a holiday', async () => {
    teacherApi({
      'GET /attendance?section_id=1': () =>
        json(200, { data: register({ editable: false, day_off: { type: 'closure', name: 'Tazaungdaing holiday' } }) }),
    })
    renderAt('/teacher/attendance/1')

    expect(
      await screen.findByText('There is no school on this day (Tazaungdaing holiday), so there is no attendance to take.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/can no longer be changed by you/)).not.toBeInTheDocument()
    expect(screen.queryByText(/not marked yet/)).not.toBeInTheDocument()
  })

  it('locks what was saved earlier for someone who may only take attendance', async () => {
    const office = subAdminUser({ 'attendance.record': [1] })
    const saved = register({
      students: [
        { ...blank('s-1', 'Demo Student One'), status: 'absent', recorded_by: 'Demo Math Teacher', version: 'v1', needs_reason: true, locked: true },
        blank('s-2', 'Demo Student Two'),
      ],
    })
    const fetchMock = mockApi({
      ...signInAs(office),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /attendance?section_id=1': () => json(200, { data: saved }),
      'POST /attendance/bulk': () => json(200, { data: saved }),
    })
    renderAt('/admin/attendance')
    const user = userEvent.setup()
    await screen.findByRole('option', { name: 'Grade 7 A (2026-2027)' })
    await user.selectOptions(screen.getByLabelText('Section'), '1')

    const locked = await screen.findByRole('group', { name: 'Attendance for Demo Student One' })
    expect(locked).toBeDisabled()
    expect(locked).toHaveAccessibleDescription(/What was saved on an earlier day is locked/)
    expect(screen.getByLabelText('Remarks for Demo Student One')).toBeDisabled()

    // A student nobody marked can still be marked, and only that row is sent.
    await user.click(screen.getByRole('button', { name: 'Mark remaining as present' }))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(await screen.findByText('Attendance saved.')).toBeInTheDocument()
    expect(postBodies(fetchMock)[0]).toMatchObject({ records: [{ student_id: 's-2', status: 'present' }] })
  })

  it('marks students, fills the rest as present, and saves the whole register', async () => {
    const fetchMock = teacherApi({
      'POST /attendance/bulk': () => json(200, { data: register() }),
    })
    renderAt('/teacher/attendance/1')
    const user = userEvent.setup()

    const studentTwo = await screen.findByRole('group', { name: 'Attendance for Demo Student Two' })
    await user.click(within(studentTwo).getByRole('radio', { name: 'Absent' }))
    await user.type(screen.getByLabelText('Remarks for Demo Student Two'), 'Sick')
    expect(screen.getByText('1 of 2 students not marked yet.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mark remaining as present' }))
    expect(screen.getByText('All 2 students marked.')).toBeInTheDocument()
    expect(within(studentTwo).getByRole('radio', { name: 'Absent' })).toBeChecked() // not overwritten

    await user.click(screen.getByRole('button', { name: 'Save attendance' }))

    expect(await screen.findByText('Attendance saved.')).toBeInTheDocument()
    expect(postBodies(fetchMock)).toEqual([
      {
        section_id: 1,
        date: '2026-11-10',
        records: [
          { student_id: 's-1', status: 'present', remarks: null, version: null },
          { student_id: 's-2', status: 'absent', remarks: 'Sick', version: null },
        ],
      },
    ])
  })

  it('shows existing attendance when the register is reopened', async () => {
    teacherApi({
      'GET /attendance?section_id=1': () =>
        json(200, {
          data: register({
            students: [
              { ...blank('s-1', 'Demo Student One'), status: 'late', remarks: 'Bus', recorded_by: 'Demo Math Teacher' },
              blank('s-2', 'Demo Student Two'),
            ],
          }),
        }),
    })
    renderAt('/teacher/attendance/1')

    const studentOne = await screen.findByRole('group', { name: 'Attendance for Demo Student One' })
    expect(within(studentOne).getByRole('radio', { name: 'Late' })).toBeChecked()
    expect(screen.getByLabelText('Remarks for Demo Student One')).toHaveValue('Bus')
  })

  it('loads another date without showing the previous day under it', async () => {
    let resolveOldDay: (r: Response) => void = () => {}
    teacherApi({
      'GET /attendance?section_id=1&date=2026-11-09': () =>
        new Promise<Response>((resolve) => {
          resolveOldDay = resolve
        }),
    })
    renderAt('/teacher/attendance/1')

    const dateInput = await screen.findByLabelText('Date')
    await screen.findByRole('group', { name: 'Attendance for Demo Student One' })
    // A date picker sets the whole value at once.
    fireEvent.change(dateInput, { target: { value: '2026-11-09' } })

    // While the 9 Nov register is loading, the 10 Nov register must not be shown.
    expect(await screen.findByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('group', { name: 'Attendance for Demo Student One' })).not.toBeInTheDocument()

    resolveOldDay(json(200, { data: register({ date: '2026-11-09' }) }))
    expect(await screen.findByRole('group', { name: 'Attendance for Demo Student One' })).toBeInTheDocument()
  })

  it('locks a date the teacher can no longer change', async () => {
    teacherApi({
      'GET /attendance?section_id=1': () => json(200, { data: register({ editable: false }) }),
    })
    renderAt('/teacher/attendance/1')

    expect(await screen.findByText(/can no longer be changed by you/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save attendance' })).not.toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Attendance for Demo Student One' })
    expect(within(group).getByRole('radio', { name: 'Present' })).toBeDisabled()
  })

  it('says when a date has not come yet, and does not offer later dates', async () => {
    teacherApi({
      'GET /attendance?section_id=1&date=2026-11-20': () =>
        json(200, { data: register({ date: '2026-11-20', editable: false }) }),
    })
    renderAt('/teacher/attendance/1?date=2026-11-20')

    expect(await screen.findByText('This date has not come yet. Attendance can be taken on the day itself.')).toBeInTheDocument()
    expect(screen.queryByText(/can no longer be changed by you/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveAttribute('max', '2026-11-10')
  })

  it('says when an earlier school year is closed', async () => {
    teacherApi({
      'GET /attendance?section_id=1': () => json(200, { data: register({ editable: false, year_closed: true }) }),
    })
    renderAt('/teacher/attendance/1')

    expect(await screen.findByText('This school year is closed. Only the Main Admin can correct its attendance.')).toBeInTheDocument()
    expect(screen.queryByText(/can no longer be changed by you/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save attendance' })).not.toBeInTheDocument()
  })

  it('shows the server explanation when saving is refused', async () => {
    teacherApi({
      'POST /attendance/bulk': () =>
        json(422, {
          message: 'Attendance cannot be recorded for a future date.',
          errors: { date: ['Attendance cannot be recorded for a future date.'] },
        }),
    })
    renderAt('/teacher/attendance/1')
    const user = userEvent.setup()

    await screen.findByRole('group', { name: 'Attendance for Demo Student One' })
    await user.click(screen.getByRole('button', { name: 'Mark remaining as present' }))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance cannot be recorded for a future date.')
    expect(screen.queryByText('Attendance saved.')).not.toBeInTheDocument()
  })
})

describe('admin attendance', () => {
  it('opens the register for the chosen section', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /attendance?section_id=1': () => json(200, { data: register() }),
    })
    renderAt('/admin/attendance')
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getByRole('option', { name: 'Grade 7 A (2026-2027)' })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Section'), '1')

    expect(await screen.findByRole('group', { name: 'Attendance for Demo Student Two' })).toBeInTheDocument()
  })
})
