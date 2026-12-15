import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AcademicYear, SchoolClass, Section } from '../types/academic'
import type { TeacherAssignment } from '../types/assignments'
import type { ExamPeriod, MarkSheet, MarkSheetStudent, ReportDetail, ReportList } from '../types/results'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }
const math = { id: 1, code: 'MATH', name: 'Mathematics' }
const english = { id: 2, code: 'ENG', name: 'English' }
const teacherUser: User = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }

const november: ExamPeriod = { id: 5, name: 'November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30', max_mark: 100, grade_bands: [] }
const october: ExamPeriod = { id: 4, name: 'October 2026', starts_on: '2026-10-01', ends_on: '2026-10-31', max_mark: 50, grade_bands: [] }

const assignment: TeacherAssignment = { id: 10, is_active: true, section: section7A, subject: math, student_count: 2 }

const row = (id: string, name: string, overrides: Partial<MarkSheetStudent> = {}): MarkSheetStudent => ({
  id,
  student_number: id.toUpperCase(),
  name,
  mark: null,
  not_assessed: false,
  comment: null,
  entered_by: null,
  report_status: null,
  editable: true,
  version: null,
  needs_reason: false,
  has_history: false,
  ...overrides,
})

const sheet = (students: MarkSheetStudent[] = [row('s-1', 'Demo Student One'), row('s-2', 'Demo Student Two')]): MarkSheet => ({
  section: section7A,
  subject: math,
  exam_period: november,
  year_closed: false,
  students,
})

const SHEET = 'GET /results?section_id=1&subject_id=1&exam_period_id=5'

const postBodies = (fetchMock: ReturnType<typeof mockApi>, method = 'POST') =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === method)
    .map(([url, init]) => ({ url: String(url).replace('http://api.test/api/v1', ''), body: init?.body ? JSON.parse(init.body as string) : null }))

function teacherApi(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...signInAs(teacherUser),
    'GET /my/assignments': () => json(200, { data: [assignment] }),
    'GET /my/assignments?years=all': () => json(200, { data: [assignment] }),
    'GET /exam-periods?academic_year_id=1': () => json(200, { data: [november, october] }),
    [SHEET]: () => json(200, { data: sheet() }),
    ...extra,
  })
}

const report = (overrides: Partial<ReportDetail> = {}): ReportDetail => ({
  id: 'r-1',
  status: 'draft',
  revision: 0,
  student: { id: 's-1', student_number: 'S-1', name: 'Demo Student One' },
  section: section7A,
  exam_period: november,
  subjects: [
    { subject: english, mark: 74, not_assessed: false, max_mark: 100, grade: null, entered_by: 'Demo English Teacher', comment: null, comment_by: null },
    { subject: math, mark: 88, not_assessed: false, max_mark: 100, grade: null, entered_by: 'Demo Math Teacher', comment: 'Strong algebra work.', comment_by: 'Demo Math Teacher' },
  ],
  general_comment: null,
  general_comment_by: null,
  attendance: { present: 18, absent: 1, late: 2, leave: 0 },
  missing_subjects: [],
  submitted_by: null,
  submitted_at: null,
  returned_by: null,
  returned_at: null,
  return_reason: null,
  published_by: null,
  published_at: null,
  correction_reason: null,
  publications: [],
  waiting_for_receipt: [],
  can: { edit: true, submit: true, return: false, reopen: false, publish: false, export: false },
  publish_blocked: null,
  ...overrides,
})

describe('teacher marks entry', () => {
  it('links each class card to marks entry and the section reports', async () => {
    teacherApi()
    renderAt('/teacher')

    expect(await screen.findByRole('link', { name: 'Enter marks for Grade 7 A (Mathematics)' })).toHaveAttribute(
      'href',
      '/teacher/results/1/1',
    )
    expect(screen.getByRole('link', { name: 'Monthly reports for Grade 7 A' })).toHaveAttribute(
      'href',
      '/teacher/sections/1/reports',
    )
  })

  it('opens on the newest exam period and saves marks and comments together', async () => {
    const fetchMock = teacherApi({ 'POST /results/bulk': () => json(200, { data: sheet() }) })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Marks · Mathematics · Grade 7 A (2026-2027)' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Exam period')).toHaveValue('5')

    await user.type(await screen.findByLabelText('Mark for Demo Student One'), '85.5')
    await user.type(screen.getByLabelText('Comment for Demo Student One'), 'Strong algebra work.')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))

    expect(await screen.findByText('Marks saved.')).toBeInTheDocument()
    expect(postBodies(fetchMock)).toEqual([
      {
        url: '/results/bulk',
        body: {
          section_id: 1,
          subject_id: 1,
          exam_period_id: 5,
          records: [
            // The untouched student is not sent, so nobody else's mark is overwritten.
            { student_id: 's-1', mark: 85.5, not_assessed: false, comment: 'Strong algebra work.', version: null },
          ],
        },
      },
    ])
  })

  it('catches marks above the maximum before sending', async () => {
    const fetchMock = teacherApi()
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    const mark = await screen.findByLabelText('Mark for Demo Student One')
    await user.type(mark, '120')
    expect(mark).toHaveAccessibleDescription('The mark cannot be more than 100.')
    expect(screen.getByRole('button', { name: 'Save marks' })).toBeDisabled()

    await user.clear(mark)
    await user.type(mark, '7a')
    expect(mark).toHaveAccessibleDescription('Enter a number such as 72 or 72.5.')

    expect(postBodies(fetchMock)).toEqual([])
  })

  it('locks students whose report is submitted and leaves them out of the save', async () => {
    const fetchMock = teacherApi({
      [SHEET]: () =>
        json(200, {
          data: sheet([
            row('s-1', 'Demo Student One'),
            row('s-2', 'Demo Student Two', { mark: 60, report_status: 'submitted', editable: false }),
          ]),
        }),
      'POST /results/bulk': () => json(200, { data: sheet() }),
    })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    expect(await screen.findByLabelText('Mark for Demo Student Two')).toBeDisabled()
    expect(screen.getByText('Awaiting approval')).toBeInTheDocument()
    expect(screen.getByText(/those marks are locked/)).toBeInTheDocument()

    await user.type(screen.getByLabelText('Mark for Demo Student One'), '70')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))

    await screen.findByText('Marks saved.')
    expect(postBodies(fetchMock)[0].body.records).toEqual([{ student_id: 's-1', mark: 70, not_assessed: false, comment: null, version: null }])
  })

  it('records a student as not assessed instead of a mark', async () => {
    const fetchMock = teacherApi({ 'POST /results/bulk': () => json(200, { data: sheet() }) })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    const mark = await screen.findByLabelText('Mark for Demo Student One')
    await user.type(mark, '0')
    await user.click(screen.getByRole('checkbox', { name: 'Demo Student One was not assessed' }))

    // Ticking clears the typed mark: not assessed is not a zero.
    expect(mark).toHaveValue('')
    expect(mark).toBeDisabled()
    expect(screen.getByText(/1 of 2 students have a result/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByText('Marks saved.')).toBeInTheDocument()
    expect(postBodies(fetchMock)[0].body.records).toEqual([
      { student_id: 's-1', mark: null, not_assessed: true, comment: null, version: null },
    ])
  })

  it('in a closed year, opens only the marks of a reopened report', async () => {
    teacherApi({
      [SHEET]: () =>
        json(200, {
          data: {
            ...sheet([
              row('s-1', 'Demo Student One', { mark: 88, version: 'v1', report_status: 'returned', needs_reason: true }),
              row('s-2', 'Demo Student Two', { mark: 70, version: 'v2', report_status: 'draft', editable: false }),
            ]),
            year_closed: true,
          },
        }),
    })
    renderAt('/teacher/results/1/1')

    expect(await screen.findByText(/This school year is closed. Marks can change only for a student whose report/)).toBeInTheDocument()
    expect(screen.queryByText(/Some reports have been submitted or published/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Mark for Demo Student One')).toBeEnabled()
    expect(screen.getByLabelText('Mark for Demo Student Two')).toBeDisabled()
  })

  it('shows a saved not-assessed student and lets the teacher enter a mark after all', async () => {
    const fetchMock = teacherApi({
      [SHEET]: () =>
        json(200, { data: sheet([row('s-1', 'Demo Student One', { not_assessed: true, version: 'v1' }), row('s-2', 'Demo Student Two')]) }),
      'POST /results/bulk': () => json(200, { data: sheet() }),
    })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    const notAssessed = await screen.findByRole('checkbox', { name: 'Demo Student One was not assessed' })
    expect(notAssessed).toBeChecked()
    expect(screen.getByRole('button', { name: 'Save marks' })).toBeDisabled()

    await user.click(notAssessed)
    await user.type(screen.getByLabelText('Mark for Demo Student One'), '62')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))

    expect(await screen.findByText('Marks saved.')).toBeInTheDocument()
    expect(postBodies(fetchMock)[0].body.records).toEqual([
      { student_id: 's-1', mark: 62, not_assessed: false, comment: null, version: 'v1' },
    ])
  })

  it('switches exam period without carrying typed marks over', async () => {
    teacherApi({
      'GET /results?section_id=1&subject_id=1&exam_period_id=4': () =>
        json(200, { data: { ...sheet(), exam_period: october } }),
    })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Mark for Demo Student One'), '90')
    await user.selectOptions(screen.getByLabelText('Exam period'), '4')

    expect(await screen.findByText(/Marks are out of 50/)).toBeInTheDocument()
    expect(screen.getByLabelText('Mark for Demo Student One')).toHaveValue('')
  })

  it('refuses a subject the teacher is not assigned to', async () => {
    teacherApi()
    renderAt('/teacher/results/1/2')

    expect(await screen.findByRole('alert')).toHaveTextContent('You are not assigned to teach this subject in this section.')
  })
})

describe('monthly reports', () => {
  const list: ReportList = {
    section: section7A,
    exam_period: november,
    subjects_required: 2,
    students: [
      { id: 's-1', student_number: 'S-1', name: 'Demo Student One', marks_entered: 2, report: { id: 'r-1', status: 'submitted', revision: 0 }, receipts: { confirmed: 1, guardians: 2 } },
      { id: 's-2', student_number: 'S-2', name: 'Demo Student Two', marks_entered: 0, report: null, receipts: null },
    ],
  }

  it('lists each student with their progress for the teacher', async () => {
    teacherApi({ 'GET /monthly-reports?section_id=1&exam_period_id=5': () => json(200, { data: list }) })
    renderAt('/teacher/sections/1/reports')

    expect(await screen.findByRole('link', { name: 'Open report for Demo Student One' })).toHaveAttribute('href', '/teacher/reports/r-1')
    expect(screen.getByText('2 of 2 recorded')).toBeInTheDocument()
    expect(screen.getByText('1 of 2')).toBeInTheDocument() // guardians who confirmed receiving it
    expect(screen.getByText('Awaiting approval')).toBeInTheDocument()
    expect(screen.getByText('Not started')).toBeInTheDocument()
    expect(screen.getByText(/1 awaiting approval/)).toBeInTheDocument()
  })

  it('tells the teacher which marks are missing instead of offering submit', async () => {
    teacherApi({
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({
            missing_subjects: ['English'],
            subjects: [{ ...report().subjects[0], mark: null }, report().subjects[1]],
            can: { edit: true, submit: false, return: false, reopen: false, publish: false, export: false },
          }),
        }),
    })
    renderAt('/teacher/reports/r-1')

    expect(await screen.findByRole('heading', { name: 'Demo Student One' })).toBeInTheDocument()
    expect(screen.getByText('Not entered')).toBeInTheDocument()
    expect(screen.getByText(/marks are needed for: English/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit for approval' })).not.toBeInTheDocument()
    // Never published: nothing to download.
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
  })

  it('shows a not-assessed subject as recorded, not missing', async () => {
    teacherApi({
      'GET /monthly-reports/r-1': () =>
        json(200, { data: report({ subjects: [{ ...report().subjects[0], mark: null, not_assessed: true }, report().subjects[1]] }) }),
    })
    renderAt('/teacher/reports/r-1')

    const english = (await screen.findByRole('rowheader', { name: 'English' })).closest('tr')!
    expect(within(english).getByText('Not assessed')).toBeInTheDocument()
    expect(screen.queryByText('Not entered')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeInTheDocument()
  })

  it('saves the general comment and submits the report', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    let current = report()
    const fetchMock = teacherApi({
      'GET /monthly-reports/r-1': () => json(200, { data: current }),
      'PUT /monthly-reports/r-1/comment': () => {
        current = { ...current, general_comment: 'A settled month.', general_comment_by: 'Demo Math Teacher' }
        return json(200, { data: current })
      },
      'POST /monthly-reports/r-1/submit': () => {
        current = {
          ...current,
          status: 'submitted',
          submitted_by: 'Demo Math Teacher',
          submitted_at: '2026-12-01T09:00:00+00:00',
          can: { edit: false, submit: false, return: false, reopen: false, publish: false, export: false },
        }
        return json(200, { data: current })
      },
    })
    renderAt('/teacher/reports/r-1')
    const user = userEvent.setup()

    expect(await screen.findByText('18')).toBeInTheDocument() // days present
    await user.type(screen.getByLabelText('General comment'), 'A settled month.')
    await user.click(screen.getByRole('button', { name: 'Save comment' }))
    expect(await screen.findByText('Comment saved.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Submit for approval' }))

    expect(await screen.findByText('Awaiting approval')).toBeInTheDocument()
    expect(screen.getByText(/Submitted by Demo Math Teacher/)).toBeInTheDocument()
    expect(screen.queryByLabelText('General comment')).not.toBeInTheDocument()
    expect(screen.getByText('A settled month.')).toBeInTheDocument()
    expect(postBodies(fetchMock, 'PUT')[0].body).toEqual({ body: 'A settled month.' })
  })

  it('lists the history newest first, in the order things happened', async () => {
    const version = { published_by: 'Demo Admin', own_report: false, receipts: [] }
    teacherApi({
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({
            status: 'published',
            revision: 2,
            returned_by: 'Demo Admin',
            returned_at: '2026-12-03T09:00:00+00:00',
            submitted_by: 'Demo Math Teacher',
            submitted_at: '2026-12-04T09:00:00+00:00',
            publications: [
              { ...version, revision: 2, published_at: '2026-12-05T09:00:00+00:00', correction_reason: 'Wrong mark' },
              { ...version, revision: 1, published_at: '2026-12-02T09:00:00+00:00', correction_reason: null },
            ],
          }),
        }),
    })
    renderAt('/teacher/reports/r-1')

    const heading = await screen.findByRole('heading', { name: 'History' })
    const rows = within(heading.parentElement!).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual([
      expect.stringContaining('Revision 2 published'),
      expect.stringContaining('Submitted by Demo Math Teacher'),
      expect.stringContaining('Returned by Demo Admin'),
      expect.stringContaining('Revision 1 published'),
    ])
  })

  it('shows the return reason on a returned report', async () => {
    teacherApi({
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({ status: 'returned', returned_by: 'Demo Administrator', return_reason: 'Check the English mark.' }),
        }),
    })
    renderAt('/teacher/reports/r-1')

    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('Returned for correction by Demo Administrator')
    expect(note).toHaveTextContent('Check the English mark.')
  })
})

describe('administrator review', () => {
  const submitted = report({
    status: 'submitted',
    submitted_by: 'Demo Math Teacher',
    submitted_at: '2026-12-01T09:00:00+00:00',
    can: { edit: false, submit: false, return: true, reopen: false, publish: true, export: false },
  })

  it('publishes a submitted report after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    let current = submitted
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () => json(200, { data: current }),
      'POST /monthly-reports/r-1/publish': () => {
        current = {
          ...current,
          status: 'published',
          revision: 1,
          publications: [{ revision: 1, published_at: '2026-12-02T09:00:00+00:00', published_by: 'Demo Admin', correction_reason: null, own_report: false, receipts: [] }],
          can: { edit: false, submit: false, return: false, reopen: false, publish: false, export: false },
        }
        return json(200, { data: current })
      },
    })
    renderAt('/admin/reports/r-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Publish' }))

    expect(await screen.findByText('Published')).toBeInTheDocument()
    expect(screen.getByText(/Revision 1 published by Demo Admin/)).toBeInTheDocument()
    expect(postBodies(fetchMock).map((c) => c.url)).toEqual(['/monthly-reports/r-1/publish'])
  })

  it('offers no download to someone who may read the report but not export it', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'reports.review': [1] })),
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({
            status: 'published',
            revision: 1,
            publications: [
              { revision: 1, published_at: '2026-12-02T09:00:00Z', published_by: 'Demo Admin', correction_reason: null, own_report: false, receipts: [] },
            ],
            can: { edit: false, submit: false, return: false, reopen: true, publish: false, export: false },
          }),
        }),
    })
    renderAt('/admin/reports/r-1')

    expect(await screen.findByText(/Revision 1 published/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
  })

  it('explains why a reviewer cannot publish a report they prepared', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () =>
        json(200, { data: { ...submitted, publish_blocked: 'own_report', can: { ...submitted.can, publish: false } } }),
    })
    renderAt('/admin/reports/r-1')

    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('Someone else needs to publish this report')
    expect(within(note).getByRole('link', { name: 'See the publishing rule' })).toHaveAttribute('href', '/admin/settings/publishing')
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Return for correction' })).toBeInTheDocument()
  })

  it('says in the history when the publisher also prepared the report', async () => {
    const version = { published_by: 'Demo Admin', published_at: '2026-12-02T09:00:00+00:00', correction_reason: null, receipts: [] }
    mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({
            status: 'published',
            revision: 2,
            publications: [
              { ...version, revision: 2, own_report: true },
              { ...version, revision: 1, own_report: null },
            ],
          }),
        }),
    })
    renderAt('/admin/reports/r-1')

    expect(await screen.findAllByText(/Published by someone who also prepared it/)).toHaveLength(1)
  })

  it('reopens a published report for correction with a reason', async () => {
    const published = report({
      status: 'published',
      revision: 1,
      can: { edit: false, submit: false, return: false, reopen: true, publish: false, export: false },
    })
    let current = published
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () => json(200, { data: current }),
      'POST /monthly-reports/r-1/reopen': (init) => {
        const { reason } = JSON.parse(init!.body as string)
        current = report({
          status: 'returned',
          revision: 1,
          return_reason: reason,
          returned_by: 'Demo Admin',
          correction_reason: reason,
          can: { edit: false, submit: false, return: false, reopen: false, publish: false, export: false },
        })
        return json(200, { data: current })
      },
    })
    renderAt('/admin/reports/r-1')
    const user = userEvent.setup()

    expect(await screen.findByText('Correct this published report')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Correct this published report'), 'The Mathematics mark was typed as 88 instead of 68.')
    await user.click(screen.getByRole('button', { name: 'Reopen for correction' }))

    expect(await screen.findByText('Correcting published version 1')).toBeInTheDocument()
    expect(screen.getByText(/Families still see version 1/)).toBeInTheDocument()
    // The reason is shown once, not again as a return note.
    expect(screen.getAllByText('The Mathematics mark was typed as 88 instead of 68.')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Reopen for correction' })).not.toBeInTheDocument()
    expect(postBodies(fetchMock)).toEqual([
      { url: '/monthly-reports/r-1/reopen', body: { reason: 'The Mathematics mark was typed as 88 instead of 68.' } },
    ])
  })

  it('labels an archived report and says who may reopen it', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({
            status: 'archived',
            revision: 1,
            can: { edit: false, submit: false, return: false, reopen: true, publish: false, export: true },
          }),
        }),
    })
    renderAt('/admin/reports/r-1')

    expect(await screen.findByText(/this report is from an earlier school year/)).toBeInTheDocument()
    expect(screen.getAllByText('Archived').length).toBeGreaterThan(0)
    expect(screen.getByText(/Only the Main Admin can reopen an archived report/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reopen for correction' })).toBeInTheDocument()
  })

  it('lists the reason with each corrected publication', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () =>
        json(200, {
          data: report({
            status: 'published',
            revision: 2,
            publications: [
              { revision: 2, published_at: '2026-12-04T09:00:00Z', published_by: 'Demo Admin', correction_reason: 'Wrong mark', own_report: false, receipts: [] },
              {
                revision: 1,
                published_at: '2026-12-02T09:00:00Z',
                published_by: 'Demo Admin',
                correction_reason: null,
                own_report: false,
                receipts: [{ name: 'Demo Guardian One', received_at: '2026-12-03T09:00:00Z' }],
              },
            ],
            waiting_for_receipt: ['Demo Guardian One', 'Demo Father'],
            can: { edit: false, submit: false, return: false, reopen: true, publish: false, export: true },
          }),
        }),
    })
    renderAt('/admin/reports/r-1')

    expect(await screen.findByText('Correction: Wrong mark')).toBeInTheDocument()
    expect(screen.getAllByText(/^Correction:/)).toHaveLength(1)
    expect(screen.getByText(/^Received by Demo Guardian One/)).toBeInTheDocument()
    expect(screen.getByText(/^Not confirmed yet: Demo Guardian One, Demo Father/)).toBeInTheDocument()
    // Published versions can be downloaded.
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument()
  })

  it('requires a reason to return a report', async () => {
    let current = submitted
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /monthly-reports/r-1': () => json(200, { data: current }),
      'POST /monthly-reports/r-1/return': (init) => {
        const { reason } = JSON.parse(init.body as string)
        if (!reason) {
          return json(422, {
            message: 'Explain what the teacher needs to correct.',
            errors: { reason: ['Explain what the teacher needs to correct.'] },
          })
        }
        current = { ...current, status: 'returned', return_reason: reason, returned_by: 'Demo Admin' }
        return json(200, { data: current })
      },
    })
    renderAt('/admin/reports/r-1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Return for correction' }))
    expect(await screen.findByLabelText('Return to teachers')).toHaveAccessibleDescription(
      'Explain what the teacher needs to correct.',
    )

    await user.type(screen.getByLabelText('Return to teachers'), 'Check the English mark.')
    await user.click(screen.getByRole('button', { name: 'Return for correction' }))

    expect(await screen.findByRole('note')).toHaveTextContent('Check the English mark.')
    expect(postBodies(fetchMock).at(-1)?.body).toEqual({ reason: 'Check the English mark.' })
  })

  it('creates an exam period with numeric ids and marks', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /exam-periods': () => json(200, { data: [] }),
      'GET /academic-years': () => json(200, { data: [year] }),
      'POST /exam-periods': () => json(201, { data: { ...november, id: 9, name: 'December 2026' } }),
    })
    renderAt('/admin/exam-periods')
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getByRole('option', { name: '2026-2027' })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Academic year'), '1')
    await user.type(screen.getByLabelText('Name'), 'December 2026')
    const maxMark = screen.getByLabelText('Maximum mark')
    await user.clear(maxMark)
    await user.type(maxMark, '50')
    const form = screen.getByRole('button', { name: 'Add exam period' }).closest('form')!
    // Date inputs are set directly; typing into them is unreliable in jsdom.
    fireEvent.change(within(form).getByLabelText('Starts on'), { target: { value: '2026-12-01' } })
    fireEvent.change(within(form).getByLabelText('Ends on'), { target: { value: '2026-12-31' } })
    await user.click(screen.getByRole('button', { name: 'Add exam period' }))

    await waitFor(() =>
      expect(postBodies(fetchMock)[0].body).toEqual({
        academic_year_id: 1,
        name: 'December 2026',
        starts_on: '2026-12-01',
        ends_on: '2026-12-31',
        max_mark: 50,
      }),
    )
  })
})
