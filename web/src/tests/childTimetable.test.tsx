import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Section } from '../types/academic'
import type { Child, ChildTimetable, FamilyLesson } from '../types/parent'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const section: Section = {
  id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 },
  academic_year: { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true },
}
const student = { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' }
const child: Child = {
  ...student, relationship: 'mother', is_active: true, section, published_reports_count: 0, new_reports_count: 0,
  next_steps: [], goals_to_answer: 0, new_entries: 0, new_answers: 0,
}
const lesson = (period: number, overrides: Partial<FamilyLesson> = {}): FamilyLesson => ({
  period: { id: period, name: `Period ${period}`, starts_at: `0${period + 7}:00`, ends_at: `0${period + 7}:45` },
  subject: { id: 1, code: 'MATH', name: 'Mathematics' }, teacher: 'Demo Math Teacher', cover_teacher: null, cancelled: false, ...overrides,
})
const week: ChildTimetable = {
  student, section, today: '2026-11-10',
  days: [
    { date: '2026-11-09', day_off: { type: 'closure', name: 'Full moon' }, lessons: [] },
    { date: '2026-11-10', day_off: null, lessons: [lesson(1), lesson(2, { cover_teacher: 'Demo Science Teacher' }), lesson(3, { cancelled: true })] },
    { date: '2026-11-11', day_off: null, lessons: [lesson(1, { teacher: null })] },
  ],
}
const nextWeek: ChildTimetable = { ...week, days: [{ date: '2026-11-17', day_off: null, lessons: [lesson(1)] }] }

describe('a child’s timetable for the family', () => {
  it('opens from the child’s card and shows cover and cancelled lessons', async () => {
    mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: [child, { ...child, id: 's-2', name: 'Demo Student Two', section: null }] }),
      'GET /my/children/s-1/timetable': () => json(200, { data: week }),
      'GET /my/children/s-1/timetable?week=next': () => json(200, { data: nextWeek }),
    })
    const user = userEvent.setup()
    renderAt('/parent')
    const link = await screen.findByRole('link', { name: 'Timetable for Demo Student One' })
    expect(screen.queryByRole('link', { name: 'Timetable for Demo Student Two' })).not.toBeInTheDocument()
    await user.click(link)

    expect(await screen.findByRole('heading', { name: 'Timetable · Demo Student One' })).toBeInTheDocument()
    const tuesday = within(await screen.findByRole('list', { name: /^Tuesday.*Today$/ })).getAllByRole('listitem')
    expect(tuesday[0]).toHaveTextContent('Period 1, 08:00–08:45MathematicsDemo Math Teacher')
    expect(tuesday[1]).toHaveTextContent('Cover teacher: Demo Science Teacher')
    expect(tuesday[1]).not.toHaveTextContent('Demo Math Teacher')
    expect(tuesday[2]).toHaveTextContent('Lesson cancelled')
    expect(screen.getByText('No school (Full moon).')).toBeInTheDocument()
    expect(screen.getByText('Teacher to be announced')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Week'), 'Next week')
    expect(await screen.findByRole('list', { name: /Nov 17/ })).toBeInTheDocument()
    expect(screen.queryByText('Lesson cancelled')).not.toBeInTheDocument()
  })

  it('says when nothing is planned, and when the child is not linked', async () => {
    let answer = () => json(200, { data: { ...week, days: [{ date: '2026-11-10', day_off: null, lessons: [] }] } })
    mockApi({ ...signInAs(guardian), 'GET /my/children/s-1/timetable': () => answer() })
    const first = renderAt('/parent/children/s-1/timetable')
    expect(await screen.findByText('The school has not planned lessons for this week.')).toBeInTheDocument()
    first.unmount()

    answer = () => json(404, { message: 'Student not found.' })
    renderAt('/parent/children/s-1/timetable')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
