import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Overview } from '../types/overview'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const section7A = {
  id: 1,
  name: 'A',
  class: { id: 1, name: 'Grade 7', grade_level: 7 },
  academic_year: { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true },
}
const periods = [
  { id: 2, name: 'December 2026', starts_on: '2026-12-01', ends_on: '2026-12-31', max_mark: 100 },
  { id: 1, name: 'November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30', max_mark: 100 },
]
const busy: Overview = {
  cover: null,
  link_requests: { waiting: 2, oldest_at: '2026-12-04T09:00:00+00:00' },
  family_requests: { new: 1, mine: 3, oldest_at: '2026-12-06T09:00:00+00:00' },
  support: { past_follow_up: 2, earliest_follow_up_on: '2026-12-03' },
  reports: [{ section: section7A, exam_period: { id: 1, name: 'November 2026' }, submitted: 5, oldest_at: '2026-12-02T09:00:00+00:00' }],
}

describe('administration overview', () => {
  it('lists what is waiting, the longest waiting first, and opens the right reports', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /overview': () => json(200, { data: busy }),
      'GET /sections': () => json(200, { data: [section7A] }),
      'GET /exam-periods?academic_year_id=1': () => json(200, { data: periods }),
      'GET /monthly-reports?section_id=1&exam_period_id=1': () =>
        json(200, { data: { section: section7A, exam_period: periods[1], subjects_required: 2, students: [] } }),
    })
    const user = userEvent.setup()
    renderAt('/admin')

    const items = within(await screen.findByRole('list', { name: 'Waiting for you' })).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('5 reports submitted for Grade 7 A (2026-2027), November 2026.Waiting since December 2'),
      expect.stringContaining('2 support goals are past their follow-up date.Waiting since December 3'),
      expect.stringContaining('2 families are waiting for you to confirm a guardian link.Waiting since December 4'),
      expect.stringContaining(
        '1 new family request that nobody has taken yet. 3 family requests you are handling.Waiting since December 6',
      ),
    ])
    expect(within(items[1]).getByRole('link', { name: 'See support goals' })).toHaveAttribute('href', '/admin/support')
    expect(within(items[2]).getByRole('link', { name: 'Review requests' })).toHaveAttribute('href', '/admin/link-requests')
    expect(within(items[3]).getByRole('link', { name: 'Open requests' })).toHaveAttribute('href', '/admin/family-requests')

    await user.click(within(items[0]).getByRole('link', { name: 'Review reports' }))
    expect(await screen.findByLabelText('Section')).toHaveValue('1')
    expect(await screen.findByLabelText('Exam period')).toHaveValue('1')
  })

  it('says when nothing is waiting', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'branding.edit': 'school' })),
      'GET /overview': () =>
        json(200, { data: { link_requests: null, family_requests: { new: 0, mine: 0, oldest_at: null }, support: { past_follow_up: 0, earliest_follow_up_on: null }, reports: [] } }),
    })
    renderAt('/admin')

    expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument()
    expect(screen.queryByText(/Coming soon/)).not.toBeInTheDocument()
  })
})
