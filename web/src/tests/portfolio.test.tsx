import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { SharingRule } from '../types/portfolioPolicy'
import type { AcademicYear, Section } from '../types/academic'
import type { PortfolioEntry, PortfolioStudent, StudentPortfolio } from '../types/portfolio'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const teacher: User = { id: 't-1', name: 'Demo Math Teacher', email: 't@example.test', role: 'teacher' }
const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const section7A: Section = { id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 }, academic_year: year }

const student = { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' }

const draft: PortfolioEntry = {
  id: 'e-1',
  kind: 'activity',
  context: 'school',
  occurred_on: '2026-12-03',
  title: 'Football practice',
  observation: 'Practised passing with teammates twice.',
  interpretation: null,
  student_words: 'I like passing.',
  next_step: null,
  author: { name: 'Demo Math Teacher', role: 'teacher' },
  is_mine: true,
  revision: 1,
  revised_at: null,
  revision_reason: null,
  earlier_versions: 0,
  shared_at: null,
  status: 'draft',
  was_shared: false,
  audience: [],
  student_agreed_at: null,
  withdrawn_at: null,
  withdrawal_reason: null,
}

const portfolio = (entries: PortfolioEntry[], sharing: SharingRule = { guardians: true, teachers: true, preselect: 'none' }): StudentPortfolio => ({
  student,
  sharing,
  seen_as_of: '2026-12-10T09:00:00+00:00',
  school_year: { name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31' },
  circle: [
    { id: 'g-1', name: 'Demo Guardian One', role: 'guardian', detail: 'mother' },
    { id: 't-2', name: 'Demo English Teacher', role: 'teacher', detail: 'English' },
  ],
  entries,
})

/** The JSON body sent with "METHOD /path". */
const bodyOf = (fetchMock: ReturnType<typeof mockApi>, key: string) => {
  const [method, path] = key.split(' ')
  const call = fetchMock.mock.calls.find(([url, init]) => (init?.method ?? 'GET') === method && url.endsWith(path))
  return JSON.parse(String(call?.[1]?.body))
}

describe('growth portfolio', () => {
  it('lists a teacher’s students by section', async () => {
    const students: PortfolioStudent[] = [
      { ...student, section: section7A, new_entries: 2 },
      { ...student, id: 's-2', name: 'Demo Student Two', section: section7A, new_entries: 0 },
    ]
    mockApi({ ...signInAs(teacher), 'GET /portfolio/students': () => json(200, { data: students }) })
    renderAt('/teacher/portfolio')

    expect(await screen.findByRole('heading', { name: 'Grade 7 A (2026-2027)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Growth portfolio for Demo Student One' })).toHaveAttribute(
      'href',
      '/teacher/portfolio/s-1',
    )
    expect(screen.getByRole('link', { name: 'Support goals for Demo Student One' })).toHaveAttribute(
      'href',
      '/teacher/support/s-1',
    )
    // Entries shared with the teacher since they last opened the portfolio.
    const [one, two] = screen.getAllByRole('listitem')
    expect(within(one).getByText('2 new entries')).toBeInTheDocument()
    expect(within(two).queryByText(/new entr/)).not.toBeInTheDocument()
  })

  it('saves a new entry as a private draft', async () => {
    let entries: PortfolioEntry[] = []
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio(entries) }),
      'POST /portfolio/students/s-1/entries': () => {
        entries = [draft]
        return json(201, { data: draft })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'New entry' }))
    expect(screen.getByText(/Only you can see it until you share it/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2026-12-03')
    await user.type(screen.getByLabelText('Activity'), 'Football practice')
    await user.type(screen.getByLabelText('What happened'), 'Practised passing with teammates twice.')
    await user.type(screen.getByLabelText('Demo Student One’s own words (optional)'), 'I like passing.')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(await screen.findByText('Private draft')).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST /portfolio/students/s-1/entries')).toEqual({
      kind: 'activity',
      context: 'school',
      occurred_on: '2026-12-03',
      title: 'Football practice',
      observation: 'Practised passing with teammates twice.',
      interpretation: null,
      student_words: 'I like passing.',
      next_step: null,
    })
  })

  it('shares with chosen people once the student agreed, and shows whom it reaches', async () => {
    let entry = draft
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio([entry]) }),
      'POST /portfolio/entries/e-1/share': () => {
        entry = { ...draft, status: 'shared', was_shared: true, audience: [{ id: 'g-1', name: 'Demo Guardian One', role: 'guardian' }] }
        return json(200, { data: entry })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'Share “Football practice”' }))
    expect(screen.getByText(/cannot undo what they have already read or saved/)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Demo Guardian One/ }))
    expect(screen.getByText('It will be shown to: Demo Guardian One.')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Demo Student One agreed to share this with the people chosen.' }))
    await user.click(screen.getByRole('button', { name: 'Share' }))

    expect(await screen.findByText('Shared with Demo Guardian One')).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST /portfolio/entries/e-1/share')).toEqual({ audience: ['g-1'], student_agreed: true })
    // Shared once: kept, so it can be withdrawn but not deleted.
    expect(screen.getByRole('button', { name: 'Withdraw “Football practice”' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete “Football practice”' })).not.toBeInTheDocument()
  })

  it('offers only the people the school allows, ticking them in advance as the school chose', async () => {
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () =>
        json(200, { data: portfolio([draft], { guardians: false, teachers: true, preselect: 'everyone' }) }),
      'POST /portfolio/entries/e-1/share': () => json(200, { data: { ...draft, status: 'shared' } }),
    })
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'Share “Football practice”' }))
    expect(screen.queryByRole('checkbox', { name: /Demo Guardian One/ })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /Demo English Teacher/ })).toBeChecked()
    expect(screen.getByText('The school does not allow sharing with the family at the moment.')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Demo Student One agreed to share this with the people chosen.' }))
    await user.click(screen.getByRole('button', { name: 'Share' }))
    await waitFor(() => expect(bodyOf(fetchMock, 'POST /portfolio/entries/e-1/share')).toEqual({ audience: ['t-2'], student_agreed: true }))
  })

  it('says when sharing is paused, and what saving a shared entry would leave out', async () => {
    const shared: PortfolioEntry = {
      ...draft,
      status: 'shared',
      was_shared: true,
      audience: [{ id: 'g-1', name: 'Demo Guardian One', role: 'guardian' }],
    }
    mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () =>
        json(200, { data: portfolio([shared, { ...draft, id: 'e-2', title: 'Chess club' }], { guardians: false, teachers: false, preselect: 'none' }) }),
    })
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'Share “Chess club”' }))
    expect(screen.getByRole('note')).toHaveTextContent('The school has paused sharing growth entries.')
    expect(screen.getByRole('button', { name: 'Share' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'Change who can see “Football practice”' }))
    expect(screen.getByText(/Saving leaves out Demo Guardian One/)).toBeInTheDocument()
  })

  it('shows the server’s reason when sharing is refused', async () => {
    mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio([draft]) }),
      'POST /portfolio/entries/e-1/share': () =>
        json(422, {
          message: 'Confirm that the student agreed.',
          code: 'validation_failed',
          errors: { student_agreed: ['Confirm that the student agreed to share this with the people chosen.'] },
          error_codes: { student_agreed: ['accepted'] },
        }),
    })
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'Share “Football practice”' }))
    await user.click(screen.getByRole('checkbox', { name: /Demo English Teacher/ }))
    await user.click(screen.getByRole('button', { name: 'Share' }))

    expect(
      await screen.findByText('Confirm that the student agreed to share this with the people chosen.'),
    ).toBeInTheDocument()
  })

  it('asks for a reason when changing a shared entry, and withdraws it', async () => {
    const shared: PortfolioEntry = {
      ...draft,
      status: 'shared',
      was_shared: true,
      audience: [{ id: 'g-1', name: 'Demo Guardian One', role: 'guardian' }],
    }
    let entry = shared
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio([entry]) }),
      'PATCH /portfolio/entries/e-1': () => {
        entry = { ...shared, revision: 2, revised_at: '2026-12-06T10:00:00+00:00', revision_reason: 'Miscounted.' }
        return json(200, { data: entry })
      },
      'POST /portfolio/entries/e-1/withdraw': () => {
        entry = { ...entry, status: 'withdrawn', withdrawn_at: '2026-12-06T11:00:00+00:00' }
        return json(200, { data: entry })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'Change “Football practice”' }))
    expect(screen.getByText('The people you shared it with will see this reason.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Why are you changing it?'), 'Miscounted.')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/Reason: Miscounted\./)).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'PATCH /portfolio/entries/e-1')).toMatchObject({ reason: 'Miscounted.' })

    await user.click(screen.getByRole('button', { name: 'Withdraw “Football practice”' }))
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByText(/Only you can see it now/)).toBeInTheDocument()
    expect(screen.getAllByText('Withdrawn').length).toBeGreaterThan(0)
  })

  it('deletes a draft that was never shared, after confirming', async () => {
    let entries = [draft]
    mockApi({
      ...signInAs(teacher),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio(entries) }),
      'DELETE /portfolio/entries/e-1': () => {
        entries = []
        return new Response(null, { status: 204 })
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/teacher/portfolio/s-1')

    await user.click(await screen.findByRole('button', { name: 'Delete “Football practice”' }))
    expect(window.confirm).toHaveBeenCalledWith('Delete the draft “Football practice”?')
    await waitFor(() => expect(screen.queryByText('Football practice')).not.toBeInTheDocument())
  })

  it('shows a family the entries shared with them, read-only', async () => {
    const fromTeacher: PortfolioEntry = {
      ...draft,
      is_mine: false,
      status: undefined,
      was_shared: undefined,
      audience: undefined,
      revision: 2,
      revised_at: '2026-12-06T10:00:00+00:00',
      revision_reason: 'Miscounted.',
    }
    mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: [] }),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio([fromTeacher]) }),
    })
    renderAt('/parent/children/s-1/portfolio')

    const card = (await screen.findByRole('heading', { name: 'Football practice' })).closest('article')!
    expect(within(card).getByText('By Demo Math Teacher (Teacher)')).toBeInTheDocument()
    expect(within(card).getByText('I like passing.')).toBeInTheDocument()
    expect(within(card).getByText(/Reason: Miscounted\./)).toBeInTheDocument()
    expect(within(card).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← My children' })).toHaveAttribute('href', '/parent')
  })

  it('lets a reader open the earlier versions of a revised entry', async () => {
    const revised: PortfolioEntry = {
      ...draft,
      is_mine: false,
      status: undefined,
      was_shared: undefined,
      audience: undefined,
      title: 'Football club',
      revision: 3,
      revised_at: '2026-12-07T10:00:00+00:00',
      revision_reason: 'The club has a name.',
      earlier_versions: 2,
    }
    const version = (revision: number, observation: string, reason: string | null) => ({
      ...draft,
      revision,
      observation,
      reason,
      made_at: '2026-12-05T09:00:00+00:00',
      replaced_at: '2026-12-06T10:00:00+00:00',
    })
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /my/children': () => json(200, { data: [] }),
      'GET /portfolio/students/s-1': () => json(200, { data: portfolio([revised]) }),
      'GET /portfolio/entries/e-1/revisions': () =>
        json(200, { data: [version(2, 'Passed three times.', 'Miscounted.'), version(1, 'Passed twice.', null)] }),
    })
    const user = userEvent.setup()
    renderAt('/parent/children/s-1/portfolio')

    const card = (await screen.findByRole('heading', { name: 'Football club' })).closest('article')!
    const toggle = within(card).getByRole('button', { name: 'See the 2 earlier versions' })
    const revisionCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/revisions')).length
    expect(revisionCalls()).toBe(0)
    await user.click(toggle)

    const list = await within(card).findByRole('list', { name: 'Earlier versions' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText(/^Version 2 · replaced on/)).toBeInTheDocument()
    expect(within(items[0]).getByText('Reason: Miscounted.')).toBeInTheDocument()
    expect(within(items[0]).getByText('Passed three times.')).toBeInTheDocument()
    expect(within(items[1]).getByText('Passed twice.')).toBeInTheDocument()
    expect(within(items[1]).queryByText(/Reason:/)).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Hide earlier versions' }))
    expect(within(card).queryByRole('list', { name: 'Earlier versions' })).not.toBeInTheDocument()
  })

  it('explains when a student’s portfolio is not available', async () => {
    mockApi({
      ...signInAs(guardian),
      'GET /portfolio/students/s-9': () => json(404, { message: 'Student not found.', code: 'not_found' }),
    })
    renderAt('/parent/children/s-9/portfolio')

    expect(await screen.findByText('This student’s portfolio is not available to you.')).toBeInTheDocument()
  })
})
