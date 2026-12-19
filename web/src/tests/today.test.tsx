import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AcademicYear, SchoolClass, Section } from '../types/academic'
import type { TeacherAssignment } from '../types/assignments'
import type { ExamPeriod } from '../types/results'
import type { TeacherToday } from '../types/today'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }
const math = { id: 1, code: 'MATH', name: 'Mathematics' }
const october: ExamPeriod = { id: 4, name: 'October 2026', starts_on: '2026-10-01', ends_on: '2026-10-31', max_mark: 100, grade_bands: [] }
const november: ExamPeriod = { id: 5, name: 'November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30', max_mark: 100, grade_bands: [] }
const teacherUser: User = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }
const assignment: TeacherAssignment = { id: 10, is_active: true, section: section7A, subject: math, student_count: 2 }
const section = { id: 1, name: 'A', class: grade7, academic_year: { id: 1, name: '2026-2027' } }

const busy: TeacherToday = {
  date: '2026-11-13',
  day_off: null,
  covers: [],
  attendance: [{ section, days: [{ date: '2026-11-09', missing: 2 }, { date: '2026-11-13', missing: 2 }] }],
  marks: [{ section, subject: { id: 1, name: 'Mathematics' }, exam_period: { id: 4, name: 'October 2026' }, missing: 3 }],
  reports: [
    { kind: 'ready', section, exam_period: { id: 5, name: 'November 2026' }, count: 2 },
    { kind: 'returned', section, exam_period: { id: 4, name: 'October 2026' }, count: 1 },
  ],
  family_requests: 0,
}

function teacherApi(today: TeacherToday, extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...signInAs(teacherUser),
    'GET /my/assignments': () => json(200, { data: [assignment] }),
    'GET /my/assignments?years=all': () => json(200, { data: [assignment] }),
    'GET /my/today': () => json(200, { data: today }),
    ...extra,
  })
}

const tasks = async () => within(await screen.findByRole('list', { name: 'Today' })).getAllByRole('listitem')

describe('teacher Today', () => {
  it('lists unfinished work, the most urgent kind first', async () => {
    teacherApi(busy)
    renderAt('/teacher')

    expect((await tasks()).map((item) => item.textContent)).toEqual([
      'Grade 7 A (2026-2027): attendance missing on 2 school days, from Monday, November 9.Take attendance',
      '1 report returned for correction: Grade 7 A (2026-2027), October 2026.Reports',
      'Mathematics, Grade 7 A (2026-2027): 3 students have no mark yet for October 2026.Enter marks',
      '2 reports ready to submit: Grade 7 A (2026-2027), November 2026.Reports',
    ])
    expect(screen.getByRole('heading', { name: 'Your classes' })).toBeInTheDocument()
  })

  it('opens the register on the first missing day', async () => {
    const fetchMock = teacherApi(busy, { 'GET /attendance?section_id=1&date=2026-11-09': () => json(404, { message: 'Not found.' }) })
    const user = userEvent.setup()
    renderAt('/teacher')

    await user.click(within((await tasks())[0]).getByRole('link', { name: 'Take attendance' }))
    expect(await screen.findByLabelText('Date')).toHaveValue('2026-11-09')
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/attendance?section_id=1&date=2026-11-09'))).toBe(true)
  })

  it('opens the mark sheet on the right exam period', async () => {
    teacherApi(busy, {
      'GET /exam-periods?academic_year_id=1': () => json(200, { data: [november, october] }),
      'GET /results?section_id=1&subject_id=1&exam_period_id=4': () => json(404, { message: 'Not found.' }),
    })
    const user = userEvent.setup()
    renderAt('/teacher')

    await user.click(within((await tasks())[2]).getByRole('link', { name: 'Enter marks' }))
    expect(await screen.findByLabelText('Exam period')).toHaveValue('4')
  })

  it('says when there is no school today and when nothing is waiting', async () => {
    teacherApi({ ...busy, date: '2026-11-14', day_off: { type: 'weekly', name: null }, attendance: [], marks: [], reports: [] })
    renderAt('/teacher')

    expect(await screen.findByText('There is no school today.')).toBeInTheDocument()
    expect(screen.getByText('Nothing is waiting for you.')).toBeInTheDocument()
  })

  it('names one missing day, or today', async () => {
    teacherApi({ ...busy, attendance: [{ section, days: [{ date: '2026-11-13', missing: 1 }] }], marks: [], reports: [] })
    renderAt('/teacher')
    expect(await screen.findByText('Grade 7 A (2026-2027): attendance not taken today for 1 student.')).toBeInTheDocument()
  })
})
