import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Child } from '../types/parent'
import type { PortfolioEntry } from '../types/portfolio'
import type { MyFamilyRequest } from '../types/requests'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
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
  new_entries: 2,
  new_answers: 1,
}
const asOf = '2026-12-10T09:00:00+00:00'
const seenBody = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url, init]) => init?.method === 'POST' && String(url).endsWith('/seen')).map(([, init]) => JSON.parse(String(init?.body)))

describe("what's new for families", () => {
  it('says on the child card what is new, with links', async () => {
    mockApi({ ...signInAs(guardian), 'GET /my/children': () => json(200, { data: [child, { ...child, id: 's-3', name: 'Demo Student Three', new_entries: 0, new_answers: 0 }] }) })
    renderAt('/parent')

    const news = await screen.findByRole('list', { name: 'New for Demo Student One' })
    expect(within(news).getByRole('link', { name: '2 new growth entries' })).toHaveAttribute('href', '/parent/children/s-1/portfolio')
    expect(within(news).getByRole('link', { name: '1 new answer to your requests' })).toHaveAttribute('href', '/parent/requests')
    expect(screen.queryByRole('list', { name: 'New for Demo Student Three' })).not.toBeInTheDocument()
  })

  it('marks new answers, then reports the list as seen', async () => {
    const answered: MyFamilyRequest = {
      id: 'r-1',
      student: { id: 's-1', name: 'Demo Student One' },
      type: 'conversation',
      topic: 'report',
      related_on: null,
      details: 'Could we talk?',
      status: 'resolved',
      submitted_at: '2026-12-07T09:00:00+00:00',
      owner: 'Demo Admin',
      outcome: 'arranged',
      response: 'Friday at 3pm.',
      resolved_at: '2026-12-08T09:00:00+00:00',
      is_new: true,
    }
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: [child] }),
      'GET /my/requests?page=1': () =>
        json(200, { data: [answered, { ...answered, id: 'r-2', is_new: false }], meta: { current_page: 1, last_page: 1, per_page: 25, total: 2 }, seen_as_of: asOf }),
    })
    renderAt('/parent/requests')

    expect(await screen.findAllByText('New answer')).toHaveLength(1)
    await waitFor(() => expect(seenBody(fetchMock)).toEqual([{ topic: 'requests', as_of: asOf }]))
  })

  it('marks new growth entries, then reports the portfolio as seen', async () => {
    const entry = (id: string, title: string, isNew: boolean): PortfolioEntry => ({
      id,
      kind: 'activity',
      context: 'school',
      occurred_on: '2026-12-09',
      title,
      observation: 'Practised passing.',
      interpretation: null,
      student_words: null,
      next_step: null,
      author: { name: 'Demo Math Teacher', role: 'teacher' },
      is_mine: false,
      revision: 1,
      revised_at: null,
      revision_reason: null,
      earlier_versions: 0,
      shared_at: '2026-12-09T09:00:00+00:00',
      is_new: isNew,
    })
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: [child] }),
      'GET /portfolio/students/s-1': () =>
        json(200, {
          data: {
            student: { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' },
            circle: [],
            sharing: { guardians: true, teachers: true, preselect: 'none' },
            entries: [entry('e-1', 'Football club', true), entry('e-2', 'Chess', false)],
            seen_as_of: asOf,
          },
        }),
    })
    renderAt('/parent/children/s-1/portfolio')

    const heading = await screen.findByRole('heading', { name: /Football club/ })
    expect(within(heading).getByText('New')).toBeInTheDocument()
    expect(within(screen.getByRole('heading', { name: /Chess/ })).queryByText('New')).not.toBeInTheDocument()
    await waitFor(() => expect(seenBody(fetchMock)).toEqual([{ topic: 'portfolio', student: 's-1', as_of: asOf }]))
  })
})
