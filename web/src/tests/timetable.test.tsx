import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Section } from '../types/academic'
import type { TeacherAssignment } from '../types/assignments'
import type { LessonPeriod, SectionTimetable, TimetableLesson } from '../types/timetable'
import type { User } from '../types/user'
import { adminUser, json, mockApi, noContent, renderAt, signInAs, subAdminUser } from './helpers'

const year = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const section7A: Section = { id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 }, academic_year: year }
const periods: LessonPeriod[] = [
  { id: 1, name: 'Period 1', starts_at: '08:00', ends_at: '08:45' },
  { id: 2, name: 'Period 2', starts_at: '08:50', ends_at: '09:35' },
]
const maths = { id: 1, code: 'MATH', name: 'Mathematics' }
const english = { id: 2, code: 'ENG', name: 'English' }
const assignment = (id: number, subject: typeof maths, name: string): TeacherAssignment => ({
  id, is_active: true, subject, section: section7A, teacher: { id: `t-${id}`, name }, student_count: null,
})
const lesson = (overrides: Partial<TimetableLesson> = {}): TimetableLesson => ({
  id: 1, weekday: 2, lesson_period_id: 1, assignment_id: 10, section: section7A, subject: maths,
  teacher: { id: 't-10', name: 'Demo Math Teacher' }, needs_teacher: false, ...overrides,
})
const sectionWeek = (overrides: Partial<SectionTimetable> = {}): SectionTimetable => ({
  section: section7A, editable: true, weekdays: [1, 2, 3, 4, 5], periods, lessons: [lesson()],
  assignments: [assignment(10, maths, 'Demo Math Teacher'), assignment(11, english, 'Demo English Teacher')],
  ...overrides,
})
const teacherUser: User = { id: 't-10', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }

const sent = (fetchMock: ReturnType<typeof mockApi>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === method).map(([, init]) => JSON.parse(String(init?.body ?? 'null')))

describe('timetable for administrators', () => {
  it('plans a lesson for a class, and says when the teacher is busy', async () => {
    let week = sectionWeek()
    let busy = false
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /timetable/sections/1': () => json(200, { data: week }),
      'PUT /timetable/sections/1/slot': () => {
        if (busy) {
          return json(422, {
            message: 'Busy', code: 'validation_failed',
            errors: { assignment_id: ['Demo Math Teacher already teaches Grade 8 A at this time.'] },
            error_codes: { assignment_id: ['timetable_teacher_busy'] },
          })
        }
        week = { ...week, lessons: [...week.lessons, lesson({ id: 2, weekday: 3, assignment_id: 11, subject: english })] }
        return json(200, { data: week })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/timetable')

    await screen.findByRole('option', { name: 'Grade 7 A (2026-2027)' })
    await user.selectOptions(screen.getByLabelText('Section'), 'Grade 7 A (2026-2027)')
    expect(await screen.findByRole('combobox', { name: 'Tuesday, Period 1' })).toHaveValue('10')
    expect(screen.queryByRole('combobox', { name: 'Saturday, Period 1' })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Wednesday, Period 1' }), 'English · Demo English Teacher')
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(sent(fetchMock, 'PUT')).toEqual([{ weekday: 3, lesson_period_id: 1, assignment_id: 11, seen_assignment_id: null }])
    expect(screen.getByRole('combobox', { name: 'Wednesday, Period 1' })).toHaveValue('11')

    busy = true
    const thursday = screen.getByRole('combobox', { name: 'Thursday, Period 2' })
    await user.selectOptions(thursday, 'Mathematics · Demo Math Teacher')
    expect(await screen.findByRole('alert')).toHaveTextContent('Demo Math Teacher already teaches Grade 8 A at this time.')
    expect(thursday).toHaveValue('')
    expect(thursday).toHaveAccessibleDescription(/already teaches/)
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()
  })

  it('empties a slot and shows lessons that need a teacher', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /timetable/sections/1': () =>
        json(200, { data: sectionWeek({ lessons: [lesson({ assignment_id: 99, needs_teacher: true })] }) }),
      'PUT /timetable/sections/1/slot': () => json(200, { data: sectionWeek({ lessons: [] }) }),
    })
    renderAt('/admin/timetable?section=1')

    const slot = await screen.findByRole('combobox', { name: 'Tuesday, Period 1' })
    expect(slot).toHaveValue('99')
    expect(screen.getByText('Needs a teacher')).toBeInTheDocument()
    await userEvent.setup().selectOptions(slot, 'Free')
    await waitFor(() =>
      expect(sent(fetchMock, 'PUT')).toEqual([{ weekday: 2, lesson_period_id: 1, assignment_id: null, seen_assignment_id: 99 }]),
    )
  })

  it('points to the lesson times when there are none, and is read only in a closed year', async () => {
    let week = sectionWeek({ periods: [], lessons: [] })
    mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /timetable/sections/1': () => json(200, { data: week }),
    })
    const first = renderAt('/admin/timetable?section=1')
    expect(await screen.findByRole('link', { name: 'Set the lesson times' })).toHaveAttribute('href', '/admin/settings/lesson-times')
    first.unmount()

    week = sectionWeek({ editable: false })
    renderAt('/admin/timetable?section=1')
    expect(await screen.findByText(/This school year is closed/)).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: /^Mathematics\s*Demo Math Teacher$/ })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Tuesday, Period 1' })).not.toBeInTheDocument()
  })

  it('opens one teacher’s week from the teachers page', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /teachers': () =>
        json(200, { data: [{ id: 't-10', name: 'Demo Math Teacher', email: 'm@example.test', staff_number: 'T-001', is_active: true }] }),
      'GET /timetable/teachers/t-10': () =>
        json(200, {
          data: { teacher: { id: 't-10', name: 'Demo Math Teacher' }, limited: false, weekdays: [1, 2, 3, 4, 5], periods, lessons: [lesson()] },
        }),
    })
    renderAt('/admin/teachers')
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Timetable of Demo Math Teacher' }))

    const table = await screen.findByRole('table', { name: 'Timetable of Demo Math Teacher' })
    expect(within(table).getByRole('cell', { name: /^Grade 7 A\s*Mathematics$/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Teacher')).toHaveValue('t-10')
  })

  it('shows who teaches on a day, and days without school', async () => {
    const day = { date: '2026-11-10', day_off: null, limited: true, periods, lessons: [{ ...lesson(), away: null }, { ...lesson({ id: 2, lesson_period_id: 2, needs_teacher: true }), away: null }] }
    mockApi({
      ...signInAs(subAdminUser({ 'assignments.manage': [1] })),
      'GET /timetable/day': () => json(200, { data: day }),
      'GET /timetable/day?date=2026-11-14': () =>
        json(200, { data: { ...day, date: '2026-11-14', day_off: { type: 'weekly', name: null }, lessons: [] } }),
    })
    renderAt('/admin/timetable?view=day')

    expect(await screen.findByRole('heading', { name: 'Tuesday, November 10, 2026' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'Period 1, 08:00–08:45 Grade 7 A Mathematics Demo Math Teacher' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Period 2.*Needs a teacher/ })).toBeInTheDocument()
    expect(screen.getByText(/Only classes you look after are shown/)).toBeInTheDocument()

    // A date picker sets the whole value at once.
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-14' } })
    expect(await screen.findByText('There is no school on this day of the week.')).toBeInTheDocument()
  })

  it('needs access to teacher assignments', async () => {
    mockApi({ ...signInAs(subAdminUser({ 'students.manage': [1] })) })
    renderAt('/admin')
    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).queryByRole('link', { name: 'Timetable' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Lesson times' })).not.toBeInTheDocument()
  })
})

describe('lesson times', () => {
  it('adds, changes and deletes a lesson time', async () => {
    let items = [periods[0]]
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /lesson-periods': () => json(200, { data: items }),
      'POST /lesson-periods': () => {
        items = periods
        return json(201, { data: items })
      },
      'PUT /lesson-periods/1': () => json(200, { data: items }),
      'DELETE /lesson-periods/2': () => {
        items = [periods[0]]
        return noContent()
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/admin/settings/lesson-times')

    await user.type(await screen.findByLabelText('Name'), 'Period 2')
    await user.type(screen.getByLabelText('Starts'), '08:50')
    await user.type(screen.getByLabelText('Ends'), '09:35')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('08:50–09:35')).toBeInTheDocument()
    expect(sent(fetchMock, 'POST')).toEqual([{ name: 'Period 2', starts_at: '08:50', ends_at: '09:35' }])

    await user.click(screen.getByRole('button', { name: 'Change Period 1' }))
    expect(screen.getByLabelText('Starts')).toHaveValue('08:00')
    await user.clear(screen.getByLabelText('Name'))
    await user.type(screen.getByLabelText('Name'), 'First')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(fetchMock, 'PUT')).toEqual([{ name: 'First', starts_at: '08:00', ends_at: '08:45' }]))

    await user.click(await screen.findByRole('button', { name: 'Delete Period 2' }))
    await waitFor(() => expect(screen.queryByText('08:50–09:35')).not.toBeInTheDocument())
  })
})

describe('a teacher’s own timetable', () => {
  it('opens from the home page and marks today', async () => {
    let lessons = [lesson()]
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [] }),
      'GET /my/timetable': () => json(200, { data: { today: 2, weekdays: [1, 2, 3, 4, 5], periods, lessons, covers: [], absences: [] } }),
    })
    const first = renderAt('/teacher')
    await userEvent.setup().click(await screen.findByRole('link', { name: 'My timetable' }))
    expect(await screen.findByRole('columnheader', { name: /^Tuesday\s*Today$/ })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: /^Grade 7 A\s*Mathematics$/ })).toBeInTheDocument()
    first.unmount()

    lessons = []
    renderAt('/teacher/timetable')
    expect(await screen.findByText('The school has not planned any lessons for you yet.')).toBeInTheDocument()
  })
})
