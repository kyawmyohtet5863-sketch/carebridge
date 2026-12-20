import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { OverseenGoal, OverseenGoalDetail, SupportGoal } from '../types/support'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const year = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const section = (id: number, name: string, grade: number) => ({
  id,
  name,
  class: { id: grade, name: `Grade ${grade}`, grade_level: grade },
  academic_year: year,
})
const s7A = section(1, 'A', 7)
const s8A = section(2, 'A', 8)
const student = { id: 's-1', student_number: 'S-0001', name: 'Demo Student One', section: s7A }

const row = (over: Partial<OverseenGoal> = {}): OverseenGoal => ({
  id: 'goal-1',
  title: 'Read aloud with confidence',
  status: 'active',
  follow_up_on: '2026-12-03',
  past_follow_up: true,
  responsible: { name: 'Demo Guardian One', role: 'guardian' },
  student,
  updated_at: '2026-12-01T09:00:00+00:00',
  ...over,
})

const goal: SupportGoal = {
  id: 'goal-1',
  title: 'Read aloud with confidence',
  student_preference: 'She wants to read football stories.',
  action: 'Read one short story aloud three evenings a week.',
  responsible: { id: 'g-1', name: 'Demo Guardian One', role: 'guardian' },
  follow_up_on: '2026-12-03',
  follow_up_due: true,
  past_follow_up: true,
  status: 'active',
  revision: 1,
  proposed_by: { id: 't-1', name: 'Demo Math Teacher', role: 'teacher' },
  created_at: '2026-11-20T09:00:00+00:00',
  can: { agree: false, comment: false, start: false, review: false, continue: false, complete: false, revise: false, close: false },
  events: [
    { type: 'proposed', by: { id: 't-1', name: 'Demo Math Teacher', role: 'teacher' }, at: '2026-11-20T09:00:00+00:00', body: null, details: null, revision: 1 },
    { type: 'commented', by: { id: 'g-1', name: 'Demo Guardian One', role: 'guardian' }, at: '2026-11-21T09:00:00+00:00', body: 'She prefers comics.', details: null, revision: 1 },
  ],
}

describe('support oversight', () => {
  it('lists goals past their follow-up date and switches to open goals in one section', async () => {
    const asked: string[] = []
    mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [s7A, s8A] }),
      'GET /support-goals?show=past_follow_up&page=1': () => json(200, { data: [row()] }),
      'GET /support-goals?show=open&page=1': () => json(200, { data: [row(), row({ id: 'goal-2', title: 'Join the chess club', status: 'proposed', past_follow_up: false })] }),
      'GET /support-goals?show=open&page=1&section_id=2': () => {
        asked.push('8A')
        return json(200, { data: [] })
      },
    })
    renderAt('/admin/support')
    const user = userEvent.setup()

    const first = await screen.findByRole('row', { name: /Read aloud with confidence/ })
    expect(first).toHaveTextContent('Demo Student One, Grade 7 A')
    expect(first).toHaveTextContent('Follow-up date passed')
    expect(within(first).getByRole('link', { name: 'Open “Read aloud with confidence” for Demo Student One' })).toHaveAttribute(
      'href',
      '/admin/support/goal-1',
    )

    await user.selectOptions(screen.getByLabelText('Show'), 'All open goals')
    expect(await screen.findByRole('row', { name: /Join the chess club/ })).toHaveTextContent('Waiting for agreement')
    await user.selectOptions(screen.getByLabelText('Section'), '2')
    expect(await screen.findByText('No open support goals.')).toBeInTheDocument()
    expect(asked).toEqual(['8A'])
  })

  it('shows one goal read only, with its timeline and who works on it', async () => {
    const detail: OverseenGoalDetail = {
      student,
      circle: [
        { id: 'g-1', name: 'Demo Guardian One', role: 'guardian', detail: 'mother' },
        { id: 't-1', name: 'Demo Math Teacher', role: 'teacher', detail: 'Mathematics' },
      ],
      goal,
    }
    mockApi({ ...signInAs(adminUser), 'GET /support-goals/goal-1': () => json(200, { data: detail }) })
    renderAt('/admin/support/goal-1')

    expect(await screen.findByRole('heading', { name: 'Support goals · Demo Student One' })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('you are not part of it')
    expect(screen.getByText('She prefers comics.')).toBeInTheDocument()
    expect(screen.getByText('Follow-up date passed')).toBeInTheDocument()
    expect(screen.getByText(/Demo Math Teacher/, { selector: 'li' })).toHaveTextContent('Teacher, Mathematics')
    expect(within(screen.getByRole('article')).queryByRole('button')).toBeNull()
  })

  it('says when a goal is out of reach', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /support-goals/goal-9': () => json(404, { message: 'Goal not found.' }) })
    renderAt('/admin/support/goal-9')

    expect(await screen.findByText('This support goal is not available to you.')).toBeInTheDocument()
  })

  it('is in the menu only for administrators who may see support goals', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'support.manage': [1] })),
      'GET /sections': () => json(200, { data: [s7A, s8A] }),
      'GET /support-goals?show=past_follow_up&page=1': () => json(200, { data: [] }),
    })
    renderAt('/admin/support')

    expect(await screen.findByText('No follow-up dates have passed.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Support goals' })).toBeInTheDocument()
    // One section: no section choice.
    expect(screen.queryByLabelText('Section')).toBeNull()
  })

  it('is closed to administrators without the grant', async () => {
    mockApi(signInAs(subAdminUser({ 'requests.manage': 'school' })))
    renderAt('/admin/support')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
    expect(screen.queryByRole('link', { name: 'Support goals' })).toBeNull()
  })
})
