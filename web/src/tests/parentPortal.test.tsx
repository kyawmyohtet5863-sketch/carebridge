import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AcademicYear, Section } from '../types/academic'
import type { Child, ChildAttendance, ChildReports, PublishedReport } from '../types/parent'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const section7A: Section = { id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 }, academic_year: year }

const one: Child = {
  id: 's-1',
  student_number: 'S-0001',
  name: 'Demo Student One',
  relationship: 'mother',
  is_active: true,
  section: section7A,
  published_reports_count: 1,
  new_reports_count: 1,
  next_steps: [],
  goals_to_answer: 0,
  new_entries: 0,
  new_answers: 0,
}
const summary = { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' }

const published: PublishedReport = {
  id: 'r-1',
  revision: 1,
  published_at: '2026-12-02T09:00:00+00:00',
  published_by: 'Demo Administrator',
  student: summary,
  section: { class: 'Grade 7', name: 'A', academic_year: '2026-2027' },
  exam_period: { name: 'November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30' },
  subjects: [
    { code: 'ENG', name: 'English', mark: 74, not_assessed: false, max_mark: 100, grade: null, comment: null },
    { code: 'MATH', name: 'Mathematics', mark: 88, not_assessed: false, max_mark: 100, grade: null, comment: 'Strong algebra work.' },
  ],
  general_comment: 'A settled month.',
  grade_bands: [],
  attendance: { present: 18, absent: 1, late: 2, leave: 0 },
  correction: null,
  received_at: null,
  archived: false,
  latest_revision: 1,
  revisions: [{ revision: 1, published_at: '2026-12-02T09:00:00+00:00', correction_reason: null }],
}

const november: ChildAttendance = {
  student: summary,
  month: '2026-11',
  totals: { present: 1, absent: 1, late: 0, leave: 0 },
  closures: [],
  days: [
    { date: '2026-11-02', status: 'present' },
    { date: '2026-11-03', status: 'absent' },
  ],
}

function parentApi(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...signInAs(guardian),
    'GET /my/children': () =>
      json(200, { data: [one, { ...one, id: 's-3', name: 'Demo Student Three', published_reports_count: 0, new_reports_count: 0 }] }),
    ...extra,
  })
}

describe('parent portal', () => {
  it('lists the guardian’s children with links to reports and attendance', async () => {
    parentApi()
    renderAt('/parent')

    expect(await screen.findByRole('heading', { name: 'Demo Student One' })).toBeInTheDocument()
    expect(screen.getByText('1 published report')).toBeInTheDocument()
    expect(screen.getAllByText(/^\d+ new$/)).toHaveLength(1)
    expect(screen.getByText('No published reports yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reports for Demo Student One' })).toHaveAttribute(
      'href',
      '/parent/children/s-1/reports',
    )
    expect(screen.getByRole('link', { name: 'Attendance for Demo Student Three' })).toHaveAttribute(
      'href',
      '/parent/children/s-3/attendance',
    )
    expect(screen.getByRole('link', { name: 'Growth portfolio for Demo Student One' })).toHaveAttribute(
      'href',
      '/parent/children/s-1/portfolio',
    )
    expect(screen.getByRole('link', { name: 'Support goals for Demo Student One' })).toHaveAttribute(
      'href',
      '/parent/children/s-1/support',
    )
  })

  it('shows agreed next steps, goals waiting for an answer and a way to check details', async () => {
    parentApi({
      'GET /my/children': () =>
        json(200, {
          data: [
            {
              ...one,
              goals_to_answer: 2,
              next_steps: [
                {
                  id: 'g-1',
                  title: 'Settle into mornings',
                  action: 'Read together for ten minutes before school',
                  responsible: 'Demo Teacher One',
                  responsible_is_you: false,
                  follow_up_on: '2026-12-18',
                  status: 'agreed',
                },
                {
                  id: 'g-2',
                  title: 'Spelling games',
                  action: 'Play a spelling game after dinner',
                  responsible: 'Demo Guardian One',
                  responsible_is_you: true,
                  follow_up_on: null,
                  status: 'active',
                },
              ],
            },
            { ...one, id: 's-3', name: 'Demo Student Three' },
          ],
        }),
    })
    renderAt('/parent')

    const steps = await screen.findByRole('heading', { name: 'Agreed next steps' })
    expect(steps).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { name: 'Agreed next steps' })).toHaveLength(1)
    expect(screen.getByText('Read together for ten minutes before school')).toBeInTheDocument()
    expect(screen.getByText('With Demo Teacher One · Looking again on December 18')).toBeInTheDocument()
    expect(screen.getByText('Your step')).toBeInTheDocument()
    expect(screen.getByText(/2 support goals are waiting for your answer/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Read and answer the support goals for Demo Student One' })).toHaveAttribute(
      'href',
      '/parent/children/s-1/support',
    )
    expect(screen.queryByRole('link', { name: /support goals for Demo Student Three$/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Check the details the school has for Demo Student Three' })).toHaveAttribute(
      'href',
      '/parent/children/s-3/profile',
    )
  })

  it('explains when no children are linked', async () => {
    parentApi({ 'GET /my/children': () => json(200, { data: [] }) })
    renderAt('/parent')

    expect(await screen.findByText(/No children are linked to your account yet/)).toBeInTheDocument()
  })

  it('lists published reports and opens one', async () => {
    const reports: ChildReports = {
      student: summary,
      reports: [
        {
          id: 'r-1',
          exam_period: published.exam_period,
          revision: 1,
          published_at: published.published_at,
          received_at: null,
          archived: false,
          academic_year: '2026-2027',
          subjects: [],
        },
      ],
    }
    parentApi({
      'GET /my/children/s-1/reports': () => json(200, { data: reports }),
      'GET /my/children/s-1/reports/r-1': () => json(200, { data: published }),
    })
    renderAt('/parent/children/s-1/reports')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: 'View November 2026 report' }))

    expect(await screen.findByRole('heading', { name: 'Demo Student One' })).toBeInTheDocument()
    const maths = screen.getByRole('row', { name: /Mathematics/ })
    expect(within(maths).getByText('88 / 100')).toBeInTheDocument()
    expect(within(maths).getByText('Strong algebra work.')).toBeInTheDocument()
    expect(screen.getByText('A settled month.')).toBeInTheDocument()
    expect(screen.getByText(/Published by Demo Administrator/)).toBeInTheDocument()
    // Without grades, marks only: no Grade column, no key.
    expect(screen.queryByRole('columnheader', { name: 'Grade' })).toBeNull()
    expect(screen.queryByText(/^Grades:/)).toBeNull()
  })

  it('labels a report from an earlier school year', async () => {
    const reports: ChildReports = {
      student: summary,
      reports: [
        { id: 'r-1', exam_period: published.exam_period, revision: 1, published_at: published.published_at, received_at: null, archived: true, academic_year: '2026-2027', subjects: [] },
      ],
    }
    parentApi({
      'GET /my/children/s-1/reports': () => json(200, { data: reports }),
      'GET /my/children/s-1/reports/r-1': () => json(200, { data: { ...published, archived: true } }),
    })
    renderAt('/parent/children/s-1/reports')
    const user = userEvent.setup()

    expect(await screen.findByText(/Earlier school year/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'View November 2026 report' }))

    expect(await screen.findByText(/This report is from an earlier school year/)).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Mathematics/ })).toBeInTheDocument()
  })

  it("shows the school's grades with what they mean, and none for a subject not assessed", async () => {
    parentApi({
      'GET /my/children/s-1/reports/r-1': () =>
        json(200, {
          data: {
            ...published,
            subjects: [
              { code: 'ENG', name: 'English', mark: null, not_assessed: true, max_mark: 100, grade: null, comment: null },
              { code: 'MATH', name: 'Mathematics', mark: 88, not_assessed: false, max_mark: 100, grade: 'A', comment: null },
            ],
            grade_bands: [
              { grade: 'A', min_percent: 80, meaning: 'Excellent' },
              { grade: 'B', min_percent: 0, meaning: null },
            ],
          },
        }),
    })
    renderAt('/parent/children/s-1/reports/r-1')

    expect(await screen.findByRole('columnheader', { name: 'Grade' })).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Mathematics/ })).getByText('A')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /English/ })).getAllByText('—').length).toBeGreaterThan(0)
    expect(screen.getByText('Grades: A from 80% (Excellent) · B from 0%')).toBeInTheDocument()
  })

  it('confirms receiving the version on screen, without suggesting agreement', async () => {
    let received_at: string | null = null
    const fetchMock = parentApi({
      'GET /my/children/s-1/reports/r-1': () => json(200, { data: { ...published, received_at } }),
      'POST /my/children/s-1/reports/r-1/receipt': () => {
        received_at = '2026-12-03T09:00:00+00:00'
        return json(200, { data: { received_at } })
      },
    })
    renderAt('/parent/children/s-1/reports/r-1')
    const user = userEvent.setup()

    expect(await screen.findByText(/does not mean that you agree/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Something is wrong/ })).toHaveAttribute(
      'href',
      '/parent/requests?child=s-1&topic=report&about=November%202026',
    )
    await user.click(screen.getByRole('button', { name: 'I have received this report' }))

    expect(await screen.findByText(/You confirmed receiving this version/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'I have received this report' })).not.toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(post[1]?.body))).toEqual({ revision: 1 })
  })

  it('shows the correction when one was published while the report was open', async () => {
    let data = published
    parentApi({
      'GET /my/children/s-1/reports/r-1': () => json(200, { data }),
      'GET /my/children/s-1/reports/r-1?revision=1': () => json(200, { data: { ...published, latest_revision: 2 } }),
      'POST /my/children/s-1/reports/r-1/receipt': () => {
        data = {
          ...published,
          revision: 2,
          latest_revision: 2,
          correction: { reason: 'Typing mistake.', replaces_revision: 1, replaces_published_at: published.published_at },
        }
        return json(409, { message: 'The school has published a newer version of this report. Please read it first.', code: 'conflict' })
      },
    })
    renderAt('/parent/children/s-1/reports/r-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'I have received this report' }))
    expect(await screen.findByText('This report was corrected')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('newer version')
    expect(screen.getByRole('button', { name: 'I have received this report' })).toBeInTheDocument()

    // An earlier version is only there to compare.
    await user.click(screen.getByRole('link', { name: 'See the earlier version' }))
    expect(await screen.findByText('This is an earlier version')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'I have received this report' })).not.toBeInTheDocument()
  })

  it('shows a subject the child was not assessed in, not as a missing mark', async () => {
    parentApi({
      'GET /my/children/s-1/reports/r-1': () =>
        json(200, {
          data: {
            ...published,
            subjects: [
              { code: 'ENG', name: 'English', mark: null, not_assessed: true, max_mark: 100, grade: null, comment: 'Away for the exam week.' },
              published.subjects[1],
            ],
          },
        }),
    })
    renderAt('/parent/children/s-1/reports/r-1')

    const english = (await screen.findByRole('rowheader', { name: 'English' })).closest('tr')!
    expect(within(english).getByText('Not assessed')).toBeInTheDocument()
    expect(within(english).getByText('Away for the exam week.')).toBeInTheDocument()
  })

  it('explains a corrected report and opens the version it replaced', async () => {
    const revisions = [
      { revision: 2, published_at: '2026-12-04T09:00:00+00:00', correction_reason: 'The Mathematics mark was typed as 88 instead of 68.' },
      { revision: 1, published_at: '2026-12-02T09:00:00+00:00', correction_reason: null },
    ]
    parentApi({
      'GET /my/children/s-1/reports/r-1': () =>
        json(200, {
          data: {
            ...published,
            revision: 2,
            latest_revision: 2,
            subjects: [published.subjects[0], { ...published.subjects[1], mark: 68 }],
            correction: {
              reason: 'The Mathematics mark was typed as 88 instead of 68.',
              replaces_revision: 1,
              replaces_published_at: '2026-12-02T09:00:00+00:00',
            },
            revisions,
          },
        }),
      'GET /my/children/s-1/reports/r-1?revision=1': () =>
        json(200, { data: { ...published, latest_revision: 2, revisions } }),
    })
    renderAt('/parent/children/s-1/reports/r-1')
    const user = userEvent.setup()

    expect(await screen.findByText('This report was corrected')).toBeInTheDocument()
    expect(screen.getByText('Reason: The Mathematics mark was typed as 88 instead of 68.')).toBeInTheDocument()
    expect(screen.getByText('68 / 100')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'See the earlier version' }))

    expect(await screen.findByText('This is an earlier version')).toBeInTheDocument()
    expect(screen.getByText('88 / 100')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the current version' })).toHaveAttribute('href', '/parent/children/s-1/reports/r-1')
  })

  it("downloads the shown version as a PDF in the reader's language", async () => {
    const fetchMock = parentApi({
      'GET /my/children/s-1/reports/r-1': () => json(200, { data: published }),
      'GET /my/children/s-1/reports/r-1/pdf?revision=1&lang=en': () =>
        new Response('%PDF-1.7', {
          status: 200,
          headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="report-s-0001-november-2026-v1.pdf"' },
        }),
    })
    // jsdom has no object URLs.
    const { createObjectURL: realCreate, revokeObjectURL: realRevoke } = URL
    const createObjectURL = vi.fn(() => 'blob:report')
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = vi.fn()
    const clicked: HTMLAnchorElement[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this)
    })
    renderAt('/parent/children/s-1/reports/r-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Download PDF' }))

    await waitFor(() => expect(clicked).toHaveLength(1))
    expect(clicked[0].download).toBe('report-s-0001-november-2026-v1.pdf')
    expect(createObjectURL).toHaveBeenCalledOnce()
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/pdf?revision=1&lang=en'))!
    expect((init?.headers as Record<string, string>).Authorization).toMatch(/^Bearer /)
    click.mockRestore()
    URL.createObjectURL = realCreate
    URL.revokeObjectURL = realRevoke
  })

  it('explains when the PDF cannot be made', async () => {
    parentApi({
      'GET /my/children/s-1/reports/r-1': () => json(200, { data: published }),
      'GET /my/children/s-1/reports/r-1/pdf?revision=1&lang=en': () =>
        json(503, { message: 'The PDF could not be created right now.', code: 'pdf_unavailable' }),
    })
    renderAt('/parent/children/s-1/reports/r-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Download PDF' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The PDF could not be created right now.')
  })

  it('prints the report', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    parentApi({ 'GET /my/children/s-1/reports/r-1': () => json(200, { data: published }) })
    renderAt('/parent/children/s-1/reports/r-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalled()
  })

  it('says so when nothing is published yet', async () => {
    parentApi({ 'GET /my/children/s-1/reports': () => json(200, { data: { student: summary, reports: [] } }) })
    renderAt('/parent/children/s-1/reports')

    expect(await screen.findByText(/No reports have been published yet/)).toBeInTheDocument()
  })

  it('does not reveal a child who is not linked', async () => {
    parentApi({ 'GET /my/children/s-9/reports': () => json(404, { message: 'Student not found.' }) })
    renderAt('/parent/children/s-9/reports')

    expect(await screen.findByRole('alert')).toHaveTextContent('This child is not linked to your account.')
  })

  it("shows the month's holidays next to the attendance", async () => {
    parentApi({
      'GET /my/children/s-1/attendance': () =>
        json(200, {
          data: { ...november, closures: [{ name: 'Tazaungdaing holiday', starts_on: '2026-11-23', ends_on: '2026-11-24' }] },
        }),
    })
    renderAt('/parent/children/s-1/attendance')

    expect(await screen.findByText('No school: Tazaungdaing holiday, Nov 23, 2026 – Nov 24, 2026')).toBeInTheDocument()
  })

  it('shows a month of attendance and switches month', async () => {
    let resolveOctober: (r: Response) => void = () => {}
    parentApi({
      'GET /my/children/s-1/attendance': () => json(200, { data: november }),
      'GET /my/children/s-1/attendance?month=2026-10': () =>
        new Promise<Response>((resolve) => {
          resolveOctober = resolve
        }),
    })
    renderAt('/parent/children/s-1/attendance')

    expect(await screen.findByText('Absent', { selector: 'li span' })).toBeInTheDocument()
    expect(screen.getByLabelText('Month')).toHaveValue('2026-11')

    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-10' } })
    // November must not be shown under October while October loads.
    expect(await screen.findByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByText('Absent', { selector: 'li span' })).not.toBeInTheDocument()

    resolveOctober(json(200, { data: { ...november, month: '2026-10', totals: { present: 0, absent: 0, late: 0, leave: 0 }, days: [] } }))
    expect(await screen.findByText('No attendance has been recorded for this month.')).toBeInTheDocument()
  })
})
