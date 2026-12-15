import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Section } from '../types/academic'
import type { AssignmentCopyPreview } from '../types/assignmentCopy'
import { adminUser, json, mockApi, renderAt, signInAs } from './helpers'

const thisYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const nextYear = { id: 2, name: '2027-2028', starts_on: '2027-06-01', ends_on: '2028-03-31', is_current: false }
const section = (id: number, grade: number, year: typeof thisYear): Section => ({
  id,
  name: 'A',
  class: { id: grade, name: `Grade ${grade}`, grade_level: grade },
  academic_year: year,
})
const s7A = section(1, 7, thisYear)
const n8A = section(10, 8, nextYear)
const row = (subject: string, teacher: string, status: 'new' | 'exists' | 'teacher_inactive') => ({
  teacher: { id: teacher, name: teacher },
  subject: { id: subject.length, name: subject },
  status,
})
const preview: AssignmentCopyPreview = {
  from: s7A,
  to: n8A,
  assignments: [row('English', 'Demo English Teacher', 'new'), row('Mathematics', 'Demo Math Teacher', 'new'), row('Science', 'Demo Old Teacher', 'teacher_inactive')],
}

describe('copy teacher assignments', () => {
  it('shows what will be copied, then copies it', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [s7A, n8A] }),
      'GET /assignment-copies?from_section_id=1&to_section_id=10': () => json(200, { data: preview }),
      'POST /assignment-copies': () =>
        json(200, {
          data: {
            ...preview,
            assignments: preview.assignments.map((a) => (a.status === 'new' ? { ...a, status: 'exists' } : a)),
            created: 2,
          },
        }),
    })
    const user = userEvent.setup()
    renderAt('/admin/copy-assignments')

    const from = await screen.findByLabelText('Copy from')
    await within(from).findByRole('option', { name: 'Grade 7 A (2026-2027)' })
    await user.selectOptions(from, 'Grade 7 A (2026-2027)')
    await user.selectOptions(screen.getByLabelText('Into'), 'Grade 8 A (2027-2028)')

    expect(await screen.findAllByText('Will be copied')).toHaveLength(2)
    expect(screen.getByText('Not copied: the teacher account is deactivated')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy 2 assignments into Grade 8 A (2027-2028)' }))

    expect(await screen.findByText(/Copied 2 assignments\. Teachers see the class once 2027-2028 is made current\./)).toBeInTheDocument()
    expect(screen.getAllByText('Already there')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /Copy 0 assignments/ })).toBeDisabled()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ from_section_id: 1, to_section_id: 10 })
  })

  it('says when there is nothing to copy', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [s7A, n8A] }),
      'GET /assignment-copies?from_section_id=1&to_section_id=10': () => json(200, { data: { ...preview, assignments: [] } }),
    })
    const user = userEvent.setup()
    renderAt('/admin/copy-assignments')

    const from = await screen.findByLabelText('Copy from')
    await within(from).findByRole('option', { name: 'Grade 7 A (2026-2027)' })
    await user.selectOptions(from, 'Grade 7 A (2026-2027)')
    await user.selectOptions(screen.getByLabelText('Into'), 'Grade 8 A (2027-2028)')

    expect(await screen.findByText('No active assignments in this class.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Copy/ })).not.toBeInTheDocument()
  })
})
