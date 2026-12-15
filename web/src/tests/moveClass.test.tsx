import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Section } from '../types/academic'
import type { EnrollmentMovePreview } from '../types/enrollmentMove'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const thisYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const nextYear = { id: 2, name: '2027-2028', starts_on: '2027-06-01', ends_on: '2028-03-31', is_current: false }
const section = (id: number, grade: number, name: string, year: typeof thisYear): Section => ({
  id,
  name,
  class: { id: grade, name: `Grade ${grade}`, grade_level: grade },
  academic_year: year,
})
const s7A = section(1, 7, 'A', thisYear)
const n8A = section(10, 8, 'A', nextYear)
const n8B = section(11, 8, 'B', nextYear)
const preview: EnrollmentMovePreview = {
  from: s7A,
  to: n8A,
  students: [
    { id: 's-1', student_number: 'S-0001', name: 'Demo Student One', in_target_year: null },
    { id: 's-2', student_number: 'S-0002', name: 'Demo Student Two', in_target_year: n8B },
  ],
}
const bodyOf = (fetchMock: ReturnType<typeof mockApi>) =>
  JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body))

async function choose(user: ReturnType<typeof userEvent.setup>) {
  const from = await screen.findByLabelText('Move students from')
  await within(from).findByRole('option', { name: 'Grade 7 A (2026-2027)' })
  await user.selectOptions(from, 'Grade 7 A (2026-2027)')
  await user.selectOptions(screen.getByLabelText('Into'), 'Grade 8 A (2027-2028)')
}

describe('move a class up', () => {
  it('ticks the students with no class that year, and enrols the chosen ones', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [s7A, n8A, n8B] }),
      'GET /enrollment-moves?from_section_id=1&to_section_id=10': () => json(200, { data: preview }),
      'POST /enrollment-moves': () =>
        json(200, {
          data: {
            ...preview,
            students: preview.students.map((s) => ({ ...s, in_target_year: n8A })),
            enrolled: 1,
            moved: 1,
            unchanged: 0,
          },
        }),
    })
    const user = userEvent.setup()
    renderAt('/admin/move-class')

    await choose(user)
    // The "from" class is not offered as the target.
    expect(within(screen.getByLabelText('Into')).queryByRole('option', { name: 'Grade 7 A (2026-2027)' })).toBeNull()
    const one = await screen.findByRole('checkbox', { name: /Demo Student One/ })
    const two = screen.getByRole('checkbox', { name: /Demo Student Two/ })
    expect(one).toBeChecked()
    expect(two).not.toBeChecked()
    expect(screen.getByText('No class in 2027-2028 yet')).toBeInTheDocument()
    expect(screen.getByText('Now in Grade 8 B (2027-2028): ticking moves them')).toBeInTheDocument()

    await user.click(two)
    await user.click(screen.getByRole('button', { name: 'Enrol 2 students in Grade 8 A (2027-2028)' }))

    expect(await screen.findByText(/Enrolled 1, moved 1 from another class, 0 already there\./)).toBeInTheDocument()
    expect(screen.getByText(/Nothing changes for them until 2027-2028 is made current\./)).toBeInTheDocument()
    expect(bodyOf(fetchMock)).toEqual({ from_section_id: 1, to_section_id: 10, students: ['s-1', 's-2'] })
    expect(screen.getAllByText('Already in this class')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /Enrol 0 students/ })).toBeDisabled()
  })

  it('shows why the school refused', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'students.manage': [1] })),
      'GET /sections': () => json(200, { data: [s7A, n8A] }),
      'GET /enrollment-moves?from_section_id=1&to_section_id=10': () =>
        json(403, { message: 'You do not have permission to do this for this section.' }),
    })
    const user = userEvent.setup()
    renderAt('/admin/move-class')

    await choose(user)
    expect(await screen.findByText('You do not have permission to do this for this section.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Enrol/ })).not.toBeInTheDocument()
  })
})
