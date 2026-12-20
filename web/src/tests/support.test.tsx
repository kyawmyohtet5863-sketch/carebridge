import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { StudentSupport, SupportGoal, SupportStep } from '../types/support'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs } from './helpers'

const teacher: User = { id: 't-1', name: 'Demo Math Teacher', email: 't@example.test', role: 'teacher' }
const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const student = { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' }
const mathTeacher = { id: 't-1', name: 'Demo Math Teacher', role: 'teacher' as const }
const mother = { id: 'g-1', name: 'Demo Guardian One', role: 'guardian' as const }

const none: Record<SupportStep, boolean> = {
  agree: false,
  comment: false,
  start: false,
  review: false,
  continue: false,
  complete: false,
  revise: false,
  close: false,
}

const proposed: SupportGoal = {
  id: 'goal-1',
  title: 'Read aloud with confidence',
  student_preference: 'She wants to read football stories.',
  action: 'Read one short football story aloud three evenings a week.',
  responsible: mother,
  follow_up_on: '2026-12-19',
  follow_up_due: false,
  past_follow_up: false,
  status: 'proposed',
  revision: 1,
  proposed_by: mathTeacher,
  created_at: '2026-12-05T09:00:00+00:00',
  can: { ...none, agree: true, comment: true, revise: true, close: true },
  events: [{ type: 'proposed', by: mathTeacher, at: '2026-12-05T09:00:00+00:00', body: null, details: null, revision: 1 }],
}

const page = (goals: SupportGoal[], canPropose: boolean): StudentSupport => ({
  student,
  circle: [
    { id: 'g-1', name: 'Demo Guardian One', role: 'guardian', detail: 'mother' },
    { id: 't-1', name: 'Demo Math Teacher', role: 'teacher', detail: 'Mathematics' },
  ],
  can_propose: canPropose,
  goals,
})

const bodyOf = (fetchMock: ReturnType<typeof mockApi>, method: string, path: string) => {
  const call = fetchMock.mock.calls.find(([url, init]) => (init?.method ?? 'GET') === method && url.endsWith(path))
  return JSON.parse(String(call?.[1]?.body))
}

describe('support goals', () => {
  it('lets a teacher propose a goal with a responsible adult and a follow-up date', async () => {
    let goals: SupportGoal[] = []
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /support/students/s-1': () => json(200, { data: page(goals, true) }),
      'POST /support/students/s-1/goals': () => {
        goals = [proposed]
        return json(201, { data: proposed })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/support/s-1')

    await user.click(await screen.findByRole('button', { name: 'Propose a goal' }))
    await user.type(screen.getByLabelText('Goal'), 'Read aloud with confidence')
    await user.type(screen.getByLabelText('What Demo Student One wants (optional)'), 'She wants to read football stories.')
    await user.type(screen.getByLabelText('One realistic action'), 'Read one short football story aloud three evenings a week.')
    await user.selectOptions(screen.getByLabelText('Responsible adult'), 'g-1')
    await user.type(screen.getByLabelText('Follow-up date'), '2026-12-19')
    await user.click(screen.getByRole('button', { name: 'Propose' }))

    expect(await screen.findByText('Waiting for agreement')).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST', '/support/students/s-1/goals')).toEqual({
      title: 'Read aloud with confidence',
      student_preference: 'She wants to read football stories.',
      action: 'Read one short football story aloud three evenings a week.',
      responsible: 'g-1',
      follow_up_on: '2026-12-19',
    })
  })

  it('lets a family agree, or comment without agreeing', async () => {
    let goal = proposed
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /support/students/s-1': () => json(200, { data: page([goal], false) }),
      'POST /support/goals/goal-1/comment': () => {
        goal = {
          ...goal,
          events: [
            ...goal.events,
            { type: 'commented', by: mother, at: '2026-12-05T10:00:00+00:00', body: 'Too many evenings.', details: null, revision: 1 },
          ],
        }
        return json(200, { data: goal })
      },
      'POST /support/goals/goal-1/agree': () => {
        goal = { ...goal, status: 'agreed', can: { ...goal.can, agree: false } }
        return json(200, { data: goal })
      },
    })
    const user = userEvent.setup()
    renderAt('/parent/children/s-1/support')

    // No teacher steps for a family.
    expect(await screen.findByRole('heading', { name: 'Read aloud with confidence' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Propose a goal' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add a comment: Read aloud with confidence' }))
    expect(screen.getByText(/Commenting does not mean you agree/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Your comment'), 'Too many evenings.')
    await user.click(screen.getByRole('button', { name: 'Add a comment' }))
    expect(await screen.findByText('Too many evenings.')).toBeInTheDocument()
    expect(screen.getByText('Waiting for agreement')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Agree: Read aloud with confidence' }))
    await user.click(screen.getByRole('button', { name: 'Agree' }))
    expect(await screen.findByText('Agreed')).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST', '/support/goals/goal-1/agree')).toEqual({ note: null, revision: 1 })
  })

  it('asks a teacher how the family agreed when recording it', async () => {
    mockApi({
      ...signInAs(teacher),
      'GET /support/students/s-1': () => json(200, { data: page([proposed], true) }),
      'POST /support/goals/goal-1/agree': () =>
        json(422, {
          message: 'Say how and when the family agreed.',
          code: 'validation_failed',
          errors: { note: ['Say how and when the family agreed.'] },
          error_codes: { note: ['support_agreement_note_required'] },
        }),
    })
    const user = userEvent.setup()
    renderAt('/teacher/support/s-1')

    await user.click(await screen.findByRole('button', { name: 'Record family agreement: Read aloud with confidence' }))
    expect(screen.getByLabelText('How and when did the family agree?')).toBeRequired()
    await user.click(screen.getByRole('button', { name: 'Record family agreement' }))
    expect(await screen.findByText('Say how and when the family agreed.')).toBeInTheDocument()
  })

  it('completes a reviewed goal with a reflection and shows the history', async () => {
    const reviewed: SupportGoal = {
      ...proposed,
      status: 'reviewed',
      can: { ...none, comment: true, continue: true, complete: true, revise: true, close: true },
      events: [
        ...proposed.events,
        { type: 'agreed', by: mother, at: '2026-12-05T10:00:00+00:00', body: null, details: null, revision: 1 },
        { type: 'started', by: mathTeacher, at: '2026-12-05T11:00:00+00:00', body: null, details: null, revision: 1 },
        { type: 'reviewed', by: mathTeacher, at: '2026-12-19T09:00:00+00:00', body: 'Read four stories.', details: null, revision: 1 },
      ],
    }
    let goal = reviewed
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /support/students/s-1': () => json(200, { data: page([goal], true) }),
      'POST /support/goals/goal-1/complete': () => {
        goal = {
          ...reviewed,
          status: 'completed',
          can: none,
          events: [
            ...reviewed.events,
            {
              type: 'completed',
              by: mathTeacher,
              at: '2026-12-19T09:30:00+00:00',
              body: 'Choosing her own stories helped.',
              details: null,
              revision: 1,
            },
          ],
        }
        return json(200, { data: goal })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/support/s-1')

    await user.click(await screen.findByRole('button', { name: 'Complete: Read aloud with confidence' }))
    expect(screen.getByText('What helped, and what did the student say about it?')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Reflection'), 'Choosing her own stories helped.')
    await user.click(screen.getByRole('button', { name: 'Complete' }))

    const card = (await screen.findByText('Completed')).closest('article')!
    expect(bodyOf(fetchMock, 'POST', '/support/goals/goal-1/complete')).toEqual({ reflection: 'Choosing her own stories helped.' })
    expect(within(card).getByText('Completed the goal')).toBeInTheDocument()
    expect(within(card).getByText('Choosing her own stories helped.')).toBeInTheDocument()
    expect(within(card).getByText('Read four stories.')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: /Close/ })).not.toBeInTheDocument()
  })

  it('revises a goal with a reason and shows what it replaced', async () => {
    let goal: SupportGoal = {
      ...proposed,
      status: 'active',
      can: { ...none, comment: true, review: true, revise: true, close: true },
    }
    const fetchMock = mockApi({
      ...signInAs(teacher),
      'GET /support/students/s-1': () => json(200, { data: page([goal], true) }),
      'POST /support/goals/goal-1/revise': () => {
        goal = {
          ...proposed,
          action: 'Two evenings a week.',
          revision: 2,
          events: [
            ...proposed.events,
            {
              type: 'revised',
              by: mathTeacher,
              at: '2026-12-06T09:00:00+00:00',
              body: 'Exams this month.',
              details: { before: { action: 'Three evenings a week.' } },
              revision: 2,
            },
          ],
        }
        return json(200, { data: goal })
      },
    })
    const user = userEvent.setup()
    renderAt('/teacher/support/s-1')

    await user.click(await screen.findByRole('button', { name: 'Revise: Read aloud with confidence' }))
    expect(screen.getByText('The family will see this reason and be asked to agree again.')).toBeInTheDocument()
    const plan = screen.getByLabelText('One realistic action')
    await user.clear(plan)
    await user.type(plan, 'Two evenings a week.')
    await user.type(screen.getByLabelText('Why are you changing the goal?'), 'Exams this month.')
    await user.click(screen.getByRole('button', { name: 'Save revision' }))

    expect(await screen.findByText('Revised the goal (version 2)')).toBeInTheDocument()
    expect(screen.getByText('Before: Three evenings a week.')).toBeInTheDocument()
    expect(screen.getByText(/Version 2/)).toBeInTheDocument()
    expect(bodyOf(fetchMock, 'POST', '/support/goals/goal-1/revise')).toMatchObject({
      action: 'Two evenings a week.',
      reason: 'Exams this month.',
    })
  })

  it('flags a goal whose follow-up is due', async () => {
    mockApi({
      ...signInAs(teacher),
      'GET /support/students/s-1': () =>
        json(200, { data: page([{ ...proposed, status: 'active', follow_up_due: true }], true) }),
    })
    renderAt('/teacher/support/s-1')

    expect(await screen.findByText('Follow-up due')).toBeInTheDocument()
    expect(screen.getByText('In progress')).toBeInTheDocument()
  })
})
