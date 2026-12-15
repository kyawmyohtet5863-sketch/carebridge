import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AcademicYear, SchoolClass, Section } from '../types/academic'
import type { TeacherAssignment } from '../types/assignments'
import type { AttendanceRegister, RegisterStudent } from '../types/attendance'
import type { ExamPeriod, MarkSheet, MarkSheetStudent } from '../types/results'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
const section7A: Section = { id: 1, name: 'A', class: grade7, academic_year: year }
const math = { id: 1, code: 'MATH', name: 'Mathematics' }
const november: ExamPeriod = { id: 5, name: 'November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30', max_mark: 100, grade_bands: [] }
const teacherUser: User = { id: 't-1', name: 'Demo Math Teacher', email: 'm@example.test', role: 'teacher' }
const assignment: TeacherAssignment = { id: 10, is_active: true, section: section7A, subject: math, student_count: 2 }

const student = (id: string, name: string, overrides: Partial<RegisterStudent> = {}): RegisterStudent => ({
  id,
  student_number: id.toUpperCase(),
  name,
  status: null,
  remarks: null,
  recorded_by: null,
  recorded_at: null,
  version: null,
  needs_reason: false,
  locked: false, has_history: false,
  ...overrides,
})

const register = (students: RegisterStudent[]): AttendanceRegister => ({
  section: section7A,
  date: '2026-11-10',
  today: '2026-11-10',
  year_closed: false,
  day_off: null,
  editable: true,
  students,
})

const markRow = (id: string, name: string, overrides: Partial<MarkSheetStudent> = {}): MarkSheetStudent => ({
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

const markSheet = (students: MarkSheetStudent[]): MarkSheet => ({
  section: section7A,
  year_closed: false,
  subject: math,
  exam_period: november,
  students,
})

const postBodies = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => JSON.parse(init!.body as string))

/** Student One was saved as present this morning; Student Two not yet. */
const loadedRegister = register([
  student('s-1', 'Demo Student One', { status: 'present', version: 'v1', recorded_by: 'Demo Math Teacher' }),
  student('s-2', 'Demo Student Two'),
])

const conflictResponse = () =>
  json(409, {
    message: 'Someone else changed these records.',
    code: 'record_changed',
    conflicts: [
      {
        student_id: 's-1',
        name: 'Demo Student One',
        current: { status: 'late', remarks: 'Bus delay' },
        version: 'v2',
        changed_by: 'Demo Admin',
        changed_at: '2026-11-10T09:00:00Z',
      },
    ],
  })

describe('record corrections', () => {
  it('shows what someone else saved and sends their version when the teacher keeps their own entry', async () => {
    let attempt = 0
    const fetchMock = mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [assignment] }),
      'GET /my/assignments?years=all': () => json(200, { data: [assignment] }),
      'GET /attendance?section_id=1': () => json(200, { data: loadedRegister }),
      'POST /attendance/bulk': () => (attempt++ === 0 ? conflictResponse() : json(200, { data: loadedRegister })),
    })
    renderAt('/teacher/attendance/1')
    const user = userEvent.setup()

    const studentOne = await screen.findByRole('group', { name: 'Attendance for Demo Student One' })
    await user.click(within(studentOne).getByRole('radio', { name: 'Absent' }))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Someone else saved a change for 1 student')
    expect(screen.getByText(/Saved by Demo Admin at .*: Late · “Bus delay”/)).toBeInTheDocument()
    // The teacher's own entry is kept, not replaced.
    expect(within(studentOne).getByRole('radio', { name: 'Absent' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(await screen.findByText('Attendance saved.')).toBeInTheDocument()

    const [first, second] = postBodies(fetchMock)
    // Only the changed student is sent, with the version it was loaded at, then the one the conflict reported.
    expect(first.records).toEqual([{ student_id: 's-1', status: 'absent', remarks: null, version: 'v1' }])
    expect(second.records).toEqual([{ student_id: 's-1', status: 'absent', remarks: null, version: 'v2' }])
  })

  it('takes the saved value instead with "Use this"', async () => {
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [assignment] }),
      'GET /my/assignments?years=all': () => json(200, { data: [assignment] }),
      'GET /attendance?section_id=1': () => json(200, { data: loadedRegister }),
      'POST /attendance/bulk': conflictResponse,
    })
    renderAt('/teacher/attendance/1')
    const user = userEvent.setup()

    const studentOne = await screen.findByRole('group', { name: 'Attendance for Demo Student One' })
    await user.click(within(studentOne).getByRole('radio', { name: 'Absent' }))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))

    await user.click(await screen.findByRole('button', { name: 'Use the saved value for Demo Student One' }))

    expect(within(studentOne).getByRole('radio', { name: 'Late' })).toBeChecked()
    expect(screen.getByLabelText('Remarks for Demo Student One')).toHaveValue('Bus delay')
    expect(screen.queryByText(/Saved by Demo Admin/)).not.toBeInTheDocument()
    // What is on screen is what is saved now, so there is nothing to save.
    expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
  })

  it('asks for a reason before correcting a mark saved on an earlier day', async () => {
    const saved = markSheet([
      markRow('s-1', 'Demo Student One', { mark: 60, version: 'v1', needs_reason: true }),
      markRow('s-2', 'Demo Student Two'),
    ])
    const fetchMock = mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [assignment] }),
      'GET /my/assignments?years=all': () => json(200, { data: [assignment] }),
      'GET /exam-periods?academic_year_id=1': () => json(200, { data: [november] }),
      'GET /results?section_id=1&subject_id=1&exam_period_id=5': () => json(200, { data: saved }),
      'POST /results/bulk': () => json(200, { data: saved }),
    })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    const mark = await screen.findByLabelText('Mark for Demo Student One')
    expect(screen.queryByLabelText(/Reason for the correction/)).not.toBeInTheDocument()

    await user.clear(mark)
    await user.type(mark, '65')
    const reason = screen.getByLabelText(/Reason for the correction/)

    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(postBodies(fetchMock)).toEqual([]) // nothing is sent without a reason

    await user.type(reason, 'Marked the wrong paper')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))

    expect(await screen.findByText('Marks saved.')).toBeInTheDocument()
    expect(postBodies(fetchMock)).toEqual([
      {
        section_id: 1,
        subject_id: 1,
        exam_period_id: 5,
        reason: 'Marked the wrong paper',
        records: [{ student_id: 's-1', mark: 65, not_assessed: false, comment: null, version: 'v1' }],
      },
    ])
  })

  it('lists the changes to a mark, newest first, with the reason', async () => {
    mockApi({
      ...signInAs(teacherUser),
      'GET /my/assignments': () => json(200, { data: [assignment] }),
      'GET /my/assignments?years=all': () => json(200, { data: [assignment] }),
      'GET /exam-periods?academic_year_id=1': () => json(200, { data: [november] }),
      'GET /results?section_id=1&subject_id=1&exam_period_id=5': () =>
        json(200, { data: markSheet([markRow('s-1', 'Demo Student One', { mark: 65, version: 'v2', has_history: true })]) }),
      'GET /results/history?section_id=1&subject_id=1&exam_period_id=5&student_id=s-1': () =>
        json(200, {
          data: [
            {
              action: 'changed',
              old: { mark: 60, comment: null },
              new: { mark: 65, comment: null },
              reason: 'Marked the wrong paper',
              changed_by: 'Demo Math Teacher',
              changed_at: '2026-11-12T08:00:00Z',
            },
            {
              action: 'recorded',
              old: null,
              new: { mark: 60, comment: null },
              reason: null,
              changed_by: 'Demo Math Teacher',
              changed_at: '2026-11-10T08:00:00Z',
            },
          ],
        }),
    })
    renderAt('/teacher/results/1/1')
    const user = userEvent.setup()

    const toggle = await screen.findByRole('button', { name: 'History for Demo Student One' })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    const items = await screen.findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Changed: 60 → 65')
    expect(items[0]).toHaveTextContent('Reason: Marked the wrong paper')
    expect(items[1]).toHaveTextContent('Recorded: 60')
  })
})
