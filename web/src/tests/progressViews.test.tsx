import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { markPoints, subjectLines } from '../features/parent-reports/marksLines'
import { countKinds } from '../features/portfolio/timeline'
import type { ChildReports, ReportMark } from '../types/parent'
import type { PortfolioEntry, StudentPortfolio } from '../types/portfolio'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const student = { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' }
const mark = (code: string, name: string, value: number | null, max = 100): ReportMark => ({ code, name, mark: value, not_assessed: value === null, max_mark: max })
const report = (month: string, subjects: ReportMark[], year = '2026-2027'): ChildReports['reports'][number] => ({
  id: `r-${month}`, exam_period: { name: `Exam ${month}`, starts_on: `${month}-01`, ends_on: `${month}-28` }, revision: 1,
  published_at: null, received_at: '2026-12-02T09:00:00+00:00', archived: false, academic_year: year, subjects,
})
const open = (reports: ChildReports['reports']) => {
  mockApi({ ...signInAs(guardian), 'GET /my/children/s-1/reports': () => json(200, { data: { student, reports } }) })
  renderAt('/parent/children/s-1/reports')
}

describe('marks by month', () => {
  it('reads each month by keyboard and in the table, oldest first', async () => {
    open([
      report('2026-10', [mark('ENG', 'English', null), mark('MATH', 'Mathematics', 88)]),
      report('2026-09', [mark('ENG', 'English', 74), mark('MATH', 'Mathematics', 80)]),
    ])
    const chart = await screen.findByRole('img', { name: /^Marks by month, 2026-2027\./ })
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    expect(screen.getByRole('status')).toHaveTextContent('Exam 2026-09')
    expect(screen.getByRole('status')).toHaveTextContent('80 of 100 Mathematics')
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    expect(screen.getByRole('status')).toHaveTextContent('Not assessed English')

    const user = userEvent.setup()
    await user.click(screen.getByText('Show as a table'))
    const rows = within(screen.getByRole('table', { name: 'Marks by month, 2026-2027' })).getAllByRole('row')
    expect(rows.map((r) => r.textContent)).toEqual(['MonthEnglishMathematics', 'Exam 2026-0974 of 10080 of 100', 'Exam 2026-10Not assessed88 of 100'])

    const maths = screen.getByRole('button', { name: 'Mathematics' })
    await user.click(maths)
    expect(maths).toHaveAttribute('aria-pressed', 'true')
  })

  it('needs two reports of one year, and lets the family choose an earlier year', async () => {
    const maths = [mark('MATH', 'Mathematics', 80)]
    open([report('2026-09', maths), report('2026-02', maths, '2025-2026'), report('2026-01', maths, '2025-2026')])
    expect(await screen.findByText(/appears once two reports/)).toBeInTheDocument()
    await userEvent.setup().selectOptions(screen.getByLabelText('School year'), '2025-2026')
    expect(screen.getByRole('img', { name: /2025-2026/ })).toBeInTheDocument()
  })

  it('leaves a gap where there is no mark, and uses percent when full marks differ', () => {
    const month = (id: string, subjects: ReportMark[]) => ({ id, name: id, starts_on: `${id}-01`, subjects })
    const same = subjectLines([
      month('2026-08', [mark('M', 'Maths', 20, 50)]), month('2026-09', [mark('M', 'Maths', null, 50)]), month('2026-10', [mark('M', 'Maths', 25, 50)]),
    ])
    expect([same.inMarks, same.top]).toEqual([true, 50])
    expect(markPoints(same.lines[0])).toEqual([[{ month: 0, share: 0.4 }], [{ month: 2, share: 0.5 }]])
    expect(subjectLines([month('2026-08', [mark('M', 'Maths', 20, 50), mark('E', 'English', 70)])]).inMarks).toBe(false)
  })
})

describe('growth timeline', () => {
  const entry = (id: string, occurred_on: string, kind: PortfolioEntry['kind'], more: Partial<PortfolioEntry> = {}): PortfolioEntry => ({
    id, kind, context: 'school', occurred_on, title: `Entry ${id}`, observation: 'Seen.', interpretation: null, student_words: null, next_step: null,
    author: { name: 'Demo Math Teacher', role: 'teacher' }, is_mine: false, revision: 1, revised_at: null, revision_reason: null,
    earlier_versions: 0, shared_at: null, ...more,
  })

  it('groups entries by month with plain counts, and no score or graph', async () => {
    const data: StudentPortfolio = {
      student, circle: [], sharing: { guardians: true, teachers: true, preselect: 'none' }, seen_as_of: '2026-12-10T09:00:00+00:00',
      school_year: { name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31' },
      entries: [
        entry('a', '2026-11-20', 'activity'), entry('b', '2026-11-05', 'activity'), entry('c', '2026-11-02', 'interest'),
        entry('d', '2026-10-09', 'achievement'), entry('e', '2026-04-01', 'activity'),
      ],
    }
    mockApi({ ...signInAs(guardian), 'GET /portfolio/students/s-1': () => json(200, { data }) })
    renderAt('/parent/children/s-1/portfolio')

    expect(await screen.findByText('This school year (2026-2027): 2 activities, 1 interest, 1 achievement.')).toBeInTheDocument()
    const november = screen.getByRole('list', { name: 'November 2026' })
    expect(within(november).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Entry a', 'Entry b', 'Entry c'])
    expect(screen.getByText('2 activities, 1 interest')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'April 2026' })).toBeInTheDocument()
    expect(document.querySelector('main')?.textContent).not.toMatch(/%/)
    expect(screen.queryByRole('img', { name: /month/i })).not.toBeInTheDocument()
  })

  it('says why a month with a draft lists more entries than it counts', async () => {
    const data: StudentPortfolio = {
      student, circle: [], sharing: { guardians: true, teachers: true, preselect: 'none' }, seen_as_of: '2026-12-10T09:00:00+00:00', school_year: null,
      entries: [
        entry('a', '2026-11-20', 'activity'), entry('b', '2026-11-05', 'activity', { is_mine: true, status: 'draft' }),
        entry('c', '2026-10-02', 'interest'), entry('d', '2026-09-02', 'interest', { is_mine: true, status: 'draft' }),
      ],
    }
    mockApi({ ...signInAs(guardian), 'GET /portfolio/students/s-1': () => json(200, { data }) })
    renderAt('/parent/children/s-1/portfolio')
    expect(await screen.findByText('1 activity · Only shared entries are counted.')).toBeInTheDocument()
    expect(screen.getByText('1 interest')).toBeInTheDocument()
    expect(screen.getAllByText(/Only shared entries/)).toHaveLength(1)
  })

  it('does not count drafts and withdrawn entries', () => {
    expect(countKinds([
      entry('a', '2026-11-20', 'activity', { status: 'shared' }), entry('b', '2026-11-20', 'activity', { status: 'draft' }),
      entry('c', '2026-11-20', 'interest', { status: 'withdrawn' }),
    ])).toEqual([{ kind: 'activity', count: 1 }])
  })
})
