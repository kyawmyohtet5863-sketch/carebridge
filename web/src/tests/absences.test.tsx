import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Absence, AbsenceDetail, LessonToCover, MyCover } from '../types/absences'
import type { Section } from '../types/academic'
import type { User } from '../types/user'
import { adminUser, json, mockApi, noContent, renderAt, signInAs, subAdminUser } from './helpers'

const year = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const section7A: Section = { id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 }, academic_year: year }
const periods = [
  { id: 1, name: 'Period 1', starts_at: '08:00', ends_at: '08:45' },
  { id: 2, name: 'Period 2', starts_at: '08:50', ends_at: '09:35' },
]
const maths = { id: 1, code: 'MATH', name: 'Mathematics' }
const mathTeacher = { id: 't-10', name: 'Demo Math Teacher' }
const science = { id: 't-12', name: 'Demo Science Teacher' }
const teachers = [mathTeacher, { id: 't-11', name: 'Demo English Teacher' }, science].map((t, i) => ({
  ...t, email: `${t.id}@example.test`, staff_number: `T-${i}`, is_active: true,
}))
const lesson = (overrides: Partial<LessonToCover> = {}): LessonToCover => ({
  date: '2026-11-10', lesson_period_id: 1, section: section7A, subject: maths, cover: null, cancelled: false, open: true,
  free: [{ id: 't-11', name: 'Demo English Teacher', knows: 'class' }, { ...science, knows: null }], ...overrides,
})
const detail = (overrides: Partial<AbsenceDetail> = {}): AbsenceDetail => ({
  id: 5, teacher: mathTeacher, starts_on: '2026-11-10', ends_on: '2026-11-10', note: 'Family matter', editable: true, limited: false, periods,
  lessons: [lesson(), lesson({ lesson_period_id: 2, free: [] })], ...overrides,
})
const absence: Absence = { id: 5, teacher: mathTeacher, starts_on: '2026-11-10', ends_on: '2026-11-10', note: null, lessons: 2, covered: 1 }
const teacherUser: User = { id: 't-12', name: 'Demo Science Teacher', email: 's@example.test', role: 'teacher' }
const cover: MyCover = { date: '2026-11-10', period: periods[0], section: section7A, subject: maths, for_teacher: 'Demo Math Teacher' }

const sent = (fetchMock: ReturnType<typeof mockApi>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === method).map(([, init]) => JSON.parse(String(init?.body ?? 'null')))

describe('absence and cover for administrators', () => {
  it('records a one-day absence and opens its lessons', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /teachers': () => json(200, { data: teachers }),
      'GET /teacher-absences?when=current': () => json(200, { data: [absence] }),
      'POST /teacher-absences': () => json(201, { data: detail() }),
      'GET /teacher-absences/5': () => json(200, { data: detail() }),
    })
    const user = userEvent.setup()
    renderAt('/admin/absences')

    expect(await screen.findByRole('cell', { name: '1 of 2' })).toBeInTheDocument()
    await user.selectOptions(await screen.findByLabelText('Teacher'), 'Demo Math Teacher')
    fireEvent.change(screen.getByLabelText('First day away'), { target: { value: '2026-11-10' } })
    await user.click(screen.getByRole('button', { name: 'Record and plan cover' }))

    expect(await screen.findByRole('heading', { name: 'Demo Math Teacher is away' })).toBeInTheDocument()
    expect(sent(fetchMock, 'POST')).toEqual([{ teacher_id: 't-10', starts_on: '2026-11-10', ends_on: '2026-11-10', note: null }])
    expect(await screen.findByRole('heading', { name: 'Tuesday, November 10, 2026' })).toBeInTheDocument()
    expect(screen.getByText('2 lessons still need cover.')).toBeInTheDocument()
    expect(screen.getByText('No teacher is free at this time.')).toBeInTheDocument()
  })

  it('saves a chosen cover at once, and says when the teacher is busy', async () => {
    let data = detail()
    let busy = true
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /teacher-absences/5': () => json(200, { data }),
      'PUT /teacher-absences/5/cover': () => {
        if (busy) {
          return json(422, {
            message: 'Busy', code: 'validation_failed',
            errors: { teacher_id: ['Demo Science Teacher already has a lesson at this time.'] },
            error_codes: { teacher_id: ['cover_teacher_busy'] },
          })
        }
        data = detail({ lessons: [lesson({ cover: science })] })
        return json(200, { data })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/absences/5')

    const select = await screen.findByRole('combobox', { name: 'Who covers Grade 7 A, Period 1' })
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Nobody yet', 'Demo English Teacher (teaches this class)', 'Demo Science Teacher', 'Cancel this lesson',
    ])
    await user.selectOptions(select, 'Demo Science Teacher')
    expect(await screen.findByRole('alert')).toHaveTextContent('Demo Science Teacher already has a lesson at this time.')
    expect(select).toHaveValue('')

    busy = false
    await user.selectOptions(select, 'Demo Science Teacher')
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(select).toHaveValue('t-12')
    expect(screen.getByText('Nothing more to cover.')).toBeInTheDocument()
    expect(sent(fetchMock, 'PUT')[1]).toEqual({
      date: '2026-11-10', section_id: 1, lesson_period_id: 1, teacher_id: 't-12', cancelled: false, seen_teacher_id: null, seen_cancelled: false,
    })
  })

  it('cancels a lesson, also when no teacher is free', async () => {
    let data = detail({ lessons: [lesson({ free: [] })] })
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /teacher-absences/5': () => json(200, { data }),
      'PUT /teacher-absences/5/cover': () => {
        data = detail({ lessons: [lesson({ free: [], cancelled: true })] })
        return json(200, { data })
      },
    })
    renderAt('/admin/absences/5')

    const select = await screen.findByRole('combobox', { name: 'Who covers Grade 7 A, Period 1' })
    expect(screen.getByText('No teacher is free at this time.')).toBeInTheDocument()
    await userEvent.setup().selectOptions(select, 'Cancel this lesson')
    expect(await screen.findByText('Nothing more to cover.')).toBeInTheDocument()
    expect(select).toHaveValue('cancelled')
    expect(sent(fetchMock, 'PUT')[0]).toMatchObject({ teacher_id: null, cancelled: true, seen_cancelled: false })
  })

  it('changes the last day and removes the absence', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /teachers': () => json(200, { data: teachers }),
      'GET /teacher-absences?when=current': () => json(200, { data: [] }),
      'GET /teacher-absences/5': () => json(200, { data: detail() }),
      'PATCH /teacher-absences/5': () => json(200, { data: detail() }),
      'DELETE /teacher-absences/5': () => noContent(),
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/admin/absences/5')

    const last = await screen.findByLabelText('Last day away')
    expect(screen.getByRole('button', { name: 'Save the last day' })).toBeDisabled()
    fireEvent.change(last, { target: { value: '2026-11-12' } })
    await user.click(screen.getByRole('button', { name: 'Save the last day' }))
    await waitFor(() => expect(sent(fetchMock, 'PATCH')).toEqual([{ ends_on: '2026-11-12' }]))

    await user.click(screen.getByRole('button', { name: 'Remove this absence' }))
    expect(await screen.findByText('No teacher is recorded as away.')).toBeInTheDocument()
  })

  it('shows past days as they were, and lets a section administrator plan cover only', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'assignments.manage': [1] })),
      'GET /teacher-absences?when=current': () => json(200, { data: [absence] }),
      'GET /teacher-absences/5': () =>
        json(200, {
          data: detail({ editable: false, limited: true, note: null, lessons: [lesson({ open: false, free: [], cover: science }), lesson({ open: false, free: [], lesson_period_id: 2 })] }),
        }),
    })
    renderAt('/admin/absences')
    await userEvent.setup().click(await screen.findByRole('link', { name: /^Demo Math Teacher, / }))

    expect(await screen.findByText('Covered by Demo Science Teacher')).toBeInTheDocument()
    expect(screen.getByText('Was not covered')).toBeInTheDocument()
    expect(screen.getByText(/Only classes you look after are shown/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove this absence' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Record an absence' })).not.toBeInTheDocument()
  })

  it('puts lessons without cover first on the overview, and on the day’s timetable', async () => {
    const base = { id: 1, weekday: 2, assignment_id: 10, section: section7A, subject: maths, teacher: mathTeacher, needs_teacher: false }
    mockApi({
      ...signInAs(adminUser),
      'GET /overview': () =>
        json(200, {
          data: {
            cover: { lessons: 2, first_on: '2026-11-10' }, link_requests: { waiting: 1, oldest_at: '2026-11-01T09:00:00+00:00' },
            family_requests: null, support: null, reports: null,
          },
        }),
      'GET /timetable/day': () =>
        json(200, {
          data: {
            date: '2026-11-10', day_off: null, limited: false, periods,
            lessons: [
              { ...base, lesson_period_id: 1, away: { absence_id: 5, cover: science, cancelled: false } },
              { ...base, id: 2, lesson_period_id: 2, away: { absence_id: 5, cover: null, cancelled: false } },
            ],
          },
        }),
    })
    const first = renderAt('/admin')
    const items = within(await screen.findByRole('list', { name: 'Waiting for you' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('2 lessons of absent teachers need cover, the first on Tuesday, November 10, 2026.')
    expect(within(items[0]).getByRole('link', { name: 'Plan cover' })).toHaveAttribute('href', '/admin/absences')
    first.unmount()

    renderAt('/admin/timetable?view=day')
    expect(await screen.findByRole('link', { name: 'Covered by Demo Science Teacher' })).toHaveAttribute('href', '/admin/absences/5')
    expect(screen.getByRole('link', { name: 'Needs cover' })).toBeInTheDocument()
  })
})

describe('covering a lesson', () => {
  it('is first in Today and opens today’s register without a date to choose', async () => {
    const fetchMock = mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [] }),
      'GET /my/today': () =>
        json(200, { data: { date: '2026-11-10', day_off: null, covers: [cover], attendance: [], marks: [], reports: [], family_requests: 1 } }),
      'GET /attendance?section_id=1': () =>
        json(200, { data: { section: section7A, date: '2026-11-10', today: '2026-11-10', editable: true, day_off: null, year_closed: false, students: [] } }),
    })
    renderAt('/teacher')

    const items = within(await screen.findByRole('list', { name: 'Today' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Period 1 (08:00–08:45): you cover Mathematics in Grade 7 A for Demo Math Teacher.')
    await userEvent.setup().click(within(items[0]).getByRole('link', { name: 'Take attendance' }))

    expect(await screen.findByRole('heading', { name: 'Attendance · Grade 7 A (2026-2027)' })).toBeInTheDocument()
    expect(screen.getByText(/take its attendance today only/)).toBeInTheDocument()
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/attendance?section_id=1'))).toBe(true))
    expect(screen.queryByLabelText('Date')).not.toBeInTheDocument()
  })

  it('shows coming covers and the teacher’s own absence in My timetable', async () => {
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/timetable': () =>
        json(200, {
          data: { today: 1, weekdays: [1, 2, 3, 4, 5], periods, lessons: [], covers: [cover], absences: [{ starts_on: '2026-11-12', ends_on: '2026-11-13' }] },
        }),
    })
    renderAt('/teacher/timetable')

    const list = await screen.findByRole('list', { name: 'Lessons you cover' })
    expect(within(list).getByText('Grade 7 A, Mathematics, for Demo Math Teacher')).toBeInTheDocument()
    expect(within(list).getByText('Tuesday, November 10, 2026 · Period 1, 08:00–08:45')).toBeInTheDocument()
    expect(screen.getByText(/The school has recorded that you are away/)).toBeInTheDocument()
  })
})
