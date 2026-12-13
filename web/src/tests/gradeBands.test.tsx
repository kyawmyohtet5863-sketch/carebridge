import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { ExamPeriod, GradeBand } from '../types/results'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const period = (id: number, name: string, grade_bands: GradeBand[] = []): ExamPeriod => ({
  id,
  name,
  starts_on: '2026-11-01',
  ends_on: '2026-11-30',
  max_mark: 100,
  grade_bands,
})
const october = period(4, 'October 2026', [
  { grade: 'A', min_percent: 80, meaning: 'Excellent' },
  { grade: 'B', min_percent: 0, meaning: null },
])
const november = period(5, 'November 2026')

describe('grade bands', () => {
  it('links each exam period to its grades', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /exam-periods': () => json(200, { data: [november, october] }),
      'GET /academic-years': () => json(200, { data: [] }),
    })
    renderAt('/admin/exam-periods')

    expect(await screen.findByRole('link', { name: 'Grades for November 2026' })).toHaveTextContent('Marks only')
    expect(screen.getByRole('link', { name: 'Grades for October 2026' })).toHaveTextContent('A, B')
  })

  it('copies grades from another period, changes one and saves them', async () => {
    let current = november
    const bodies: unknown[] = []
    mockApi({
      ...signInAs(adminUser),
      'GET /exam-periods/5/grade-bands': () => json(200, { data: { exam_period: current, locked: false } }),
      'GET /exam-periods': () => json(200, { data: [november, october] }),
      'PUT /exam-periods/5/grade-bands': (init) => {
        const body = JSON.parse(init!.body as string)
        bodies.push(body)
        current = { ...november, grade_bands: body.bands }
        return json(200, { data: { exam_period: current, locked: false } })
      },
    })
    renderAt('/admin/exam-periods/5/grades')
    const user = userEvent.setup()

    expect(await screen.findByText('No grades: reports show marks only.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Copy from'), 'October 2026')
    const from = screen.getAllByLabelText('From (%)')
    await user.clear(from[0])
    await user.type(from[0], '75')
    await user.click(screen.getByRole('button', { name: 'Save grades' }))

    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(bodies).toEqual([
      {
        bands: [
          { grade: 'A', min_percent: 75, meaning: 'Excellent' },
          { grade: 'B', min_percent: 0, meaning: null },
        ],
      },
    ])
  })

  it("starts the first grade at 0% and shows the server's reasons", async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /exam-periods/5/grade-bands': () => json(200, { data: { exam_period: november, locked: false } }),
      'GET /exam-periods': () => json(200, { data: [november] }),
      'PUT /exam-periods/5/grade-bands': () =>
        json(422, {
          message: 'x',
          code: 'validation_failed',
          errors: { 'bands.0.meaning': ['Too long.'] },
          error_codes: { 'bands.0.meaning': ['max'] },
        }),
    })
    renderAt('/admin/exam-periods/5/grades')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Add a grade' }))
    expect(screen.getByLabelText('From (%)')).toHaveValue(0)
    expect(screen.queryByLabelText('Copy from')).toBeNull() // no other period has grades
    await user.type(screen.getByLabelText('Grade'), 'A')
    await user.click(screen.getByRole('button', { name: 'Save grades' }))
    expect(await screen.findByLabelText('What it means (optional)')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows locked grades without a form once a report is published', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /exam-periods/4/grade-bands': () => json(200, { data: { exam_period: october, locked: true } }),
      'GET /exam-periods': () => json(200, { data: [october] }),
    })
    renderAt('/admin/exam-periods/4/grades')

    expect(await screen.findByRole('note')).toHaveTextContent('grades cannot change')
    expect(screen.getByText('Grades: A from 80% (Excellent) · B from 0%')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save grades' })).toBeNull()
  })

  it('needs access to the school structure', async () => {
    mockApi(signInAs(subAdminUser({ 'reports.publish': 'school' })))
    renderAt('/admin/exam-periods/5/grades')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
  })
})
