import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Child, ChildProfile } from '../types/parent'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const section = (id: number, name: string, year: string) => ({
  id,
  name,
  class: { id: 1, name: 'Grade 7', grade_level: 7 },
  academic_year: { id, name: year, starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: id === 1 },
})
const profile: ChildProfile = {
  id: 's-1',
  student_number: 'S-0001',
  name: 'Demo Student One',
  date_of_birth: '2014-03-09',
  is_active: true,
  section: section(1, 'A', '2026-2027'),
  classes: [section(1, 'A', '2026-2027'), section(2, 'B', '2025-2026')],
  link: { relationship: 'mother', verified_on: '2026-12-03', expires_on: null },
  teachers: [{ name: 'Demo Math Teacher', subjects: 'Mathematics, Science' }],
  open_corrections: [],
}
const child: Child = {
  id: 's-1',
  name: 'Demo Student One',
  student_number: 'S-0001',
  relationship: 'mother',
  is_active: true,
  section: null,
  published_reports_count: 0,
  new_reports_count: 0,
  next_steps: [],
  goals_to_answer: 0,
  new_entries: 0,
  new_answers: 0,
}

describe('child profile', () => {
  it('shows the record, the link and the teachers', async () => {
    mockApi({ ...signInAs(guardian), 'GET /my/children/s-1/profile': () => json(200, { data: profile }) })
    renderAt('/parent/children/s-1/profile')

    expect(await screen.findByRole('heading', { name: 'Details · Demo Student One' })).toBeInTheDocument()
    expect(screen.getByText('S-0001')).toBeInTheDocument()
    expect(screen.getByText('3/9/2014')).toBeInTheDocument()
    expect(screen.getByText('mother')).toBeInTheDocument()
    expect(screen.getByText('Checked by the school on')).toBeInTheDocument()
    expect(screen.getByText('Demo Math Teacher')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Classes' })).toBeInTheDocument()
    expect(screen.getByText('Grade 7 B (2025-2026)')).toBeInTheDocument()
    expect(screen.queryByText('Corrections you asked for')).not.toBeInTheDocument()
    // The school's check of the link is a fact about the school, not something to correct.
    expect(screen.queryByRole('link', { name: 'Ask for a correction: Checked by the school on' })).not.toBeInTheDocument()
  })

  it('opens the request form filled in for the detail that is wrong', async () => {
    mockApi({
      ...signInAs(guardian),
      'GET /my/children/s-1/profile': () => json(200, { data: profile }),
      'GET /my/children': () => json(200, { data: [child] }),
      'GET /my/requests?page=1': () => json(200, { data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    })
    const user = userEvent.setup()
    renderAt('/parent/children/s-1/profile')

    await user.click(await screen.findByRole('link', { name: 'Ask for a correction: Date of birth' }))
    expect(await screen.findByLabelText('Child')).toHaveValue('s-1')
    expect(screen.getByLabelText('What is it about?')).toHaveValue('profile')
    expect(screen.getByLabelText(/What is wrong/)).toHaveValue('Date of birth: ')
  })

  it('shows corrections already on their way, and a missing date of birth', async () => {
    mockApi({
      ...signInAs(guardian),
      'GET /my/children/s-1/profile': () =>
        json(200, {
          data: {
            ...profile,
            date_of_birth: null,
            classes: [profile.classes[0]],
            open_corrections: [{ id: 'r-1', details: 'Date of birth: 9 April.', status: 'submitted', submitted_at: '2026-12-07T09:00:00+00:00' }],
          },
        }),
    })
    renderAt('/parent/children/s-1/profile')

    const box = (await screen.findByRole('heading', { name: 'Corrections you asked for' })).parentElement!
    expect(within(box).getByText(/Date of birth: 9 April\./)).toBeInTheDocument()
    expect(within(box).getByRole('link', { name: 'See your requests' })).toHaveAttribute('href', '/parent/requests')
    expect(screen.getByText('Not recorded')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Classes' })).not.toBeInTheDocument()
  })

  it('says when the child is not linked', async () => {
    mockApi({ ...signInAs(guardian), 'GET /my/children/s-9/profile': () => json(404, { message: 'Student not found.' }) })
    renderAt('/parent/children/s-9/profile')

    expect(await screen.findByText('This child is not linked to your account.')).toBeInTheDocument()
  })
})
