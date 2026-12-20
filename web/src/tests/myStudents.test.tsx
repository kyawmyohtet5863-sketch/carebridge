import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { MyStudent, MyStudentRow } from '../types/myStudents'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const teacher: User = { id: 't-2', name: 'Demo English Teacher', email: 't@example.test', role: 'teacher' }
const year = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const s7A = { id: 1, name: 'A', class: { id: 1, name: 'Grade 7', grade_level: 7 }, academic_year: year }
const rows: MyStudentRow[] = [
  { id: 's-1', student_number: 'S-0001', name: 'Demo Student One', section: s7A, family_count: 1 },
  { id: 's-2', student_number: 'S-0002', name: 'Demo Student Two', section: s7A, family_count: 0 },
]
const one: MyStudent = {
  student: rows[0],
  your_subjects: ['English'],
  family: [{ name: 'Demo Guardian One', relationship: 'mother', verified_on: '2026-11-02' }],
  teachers: [
    { name: 'Demo English Teacher', subjects: 'English', is_you: true },
    { name: 'Demo Math Teacher', subjects: 'Mathematics', is_you: false },
  ],
  attendance: { from: '2026-12-01', to: '2026-12-10', totals: { present: 6, absent: 1, late: 0, leave: 0 } },
  support: { open: 2, waiting_for_agreement: 1, past_follow_up: 1 },
  portfolio: { yours: 0, shared_with_you: 3 },
}

describe('my students', () => {
  it('lists the teacher’s students by section and opens one', async () => {
    mockApi({
      ...signInAs(teacher),
      'GET /my/assignments': () => json(200, { data: [] }),
      'GET /my/students': () => json(200, { data: rows }),
      'GET /my/students/s-1': () => json(200, { data: one }),
    })
    const user = userEvent.setup()
    renderAt('/teacher')

    await user.click(await screen.findByRole('link', { name: 'My students' }))
    expect(await screen.findByRole('heading', { name: 'Grade 7 A (2026-2027)' })).toBeInTheDocument()
    expect(screen.getByText(/1 verified family member/)).toBeInTheDocument()
    expect(screen.getByText(/No verified family yet/)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Demo Student One' }))
    expect(await screen.findByRole('heading', { name: 'Demo Student One' })).toBeInTheDocument()
    expect(screen.getByText(/You teach English/)).toBeInTheDocument()
    expect(screen.getByText('Demo Guardian One')).toBeInTheDocument()
    expect(screen.getByText('Demo English Teacher (you)')).toBeInTheDocument()
    const attendance = screen.getByRole('heading', { name: /Attendance, December 1 to December 10/ }).parentElement!
    expect(within(attendance).getByText('Absent').nextSibling).toHaveTextContent('1')
    expect(screen.getByText(/2 open support goals. 1 waiting for the family’s agreement. 1 past the follow-up date./)).toBeInTheDocument()
    expect(screen.getByText('Growth entries: 0 written by you, 3 shared with you.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Support goals' })).toHaveAttribute('href', '/teacher/support/s-1')
  })

  it('says when a student is not in the teacher’s classes', async () => {
    mockApi({ ...signInAs(teacher), 'GET /my/students/s-9': () => json(404, { message: 'Student not found.' }) })
    renderAt('/teacher/students/s-9')

    expect(await screen.findByText('This student is not in a class you teach.')).toBeInTheDocument()
  })
})
