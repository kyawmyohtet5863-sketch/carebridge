import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton, TextAreaField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import type { MessageKey } from '../../i18n/en'
import { useI18n } from '../../i18n/I18nContext'
import type { CircleMember } from '../../types/portfolio'
import type { StudentSupport, SupportEvent, SupportGoal, SupportStep } from '../../types/support'
import { useAuth } from '../auth/AuthContext'
import { GoalForm } from './GoalForm'

interface SupportGoalsPageProps {
  backTo: string
  backLabel: MessageKey
}

/**
 * /teacher/support/:studentId and /parent/children/:studentId/support: a
 * student's support goals and their timelines. Buttons follow each goal's
 * `can` flags; the server checks every step.
 */
export function SupportGoalsPage({ backTo, backLabel }: SupportGoalsPageProps) {
  const { t } = useI18n()
  const { studentId = '' } = useParams()
  const support = useResource<StudentSupport>(`/support/students/${studentId}`)
  const [proposing, setProposing] = useState(false)
  const data = support.data

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to={backTo} className="text-sm text-primary-700 hover:underline">
          ← {t(backLabel)}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('support.title')}
          {data ? ` · ${data.student.name}` : ''}
        </h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('support.intro')}</p>
      </div>

      {support.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={support.status === 404 ? t('support.notFound') : support.error} />
      ) : (
        <>
          {data.can_propose &&
            (proposing ? (
              <GoalForm
                studentId={studentId}
                studentName={data.student.name}
                circle={data.circle}
                onCancel={() => setProposing(false)}
                onSaved={async () => {
                  setProposing(false)
                  await support.reload()
                }}
              />
            ) : (
              <PrimaryButton type="button" onClick={() => setProposing(true)}>
                {t('support.propose')}
              </PrimaryButton>
            ))}

          {data.goals.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('support.empty')}</p>
          ) : (
            <ul className="space-y-4">
              {data.goals.map((goal) => (
                <li key={`${goal.id}-${goal.status}-${goal.revision}-${goal.events.length}`}>
                  <GoalCard
                    goal={goal}
                    circle={data.circle}
                    studentId={studentId}
                    studentName={data.student.name}
                    reload={support.reload}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

const statusStyle: Record<SupportGoal['status'], string> = {
  proposed: 'bg-accent-50 text-accent-900',
  agreed: 'bg-primary-50 text-primary-800',
  active: 'bg-primary-50 text-primary-800',
  reviewed: 'bg-primary-50 text-primary-800',
  completed: 'bg-neutral-100 text-neutral-700',
  closed: 'bg-neutral-100 text-neutral-700',
}

type Mode = SupportStep | 'view'

interface GoalCardProps {
  goal: SupportGoal
  circle: CircleMember[]
  studentId: string
  studentName: string
  reload: () => Promise<void>
}

function GoalCard({ goal, circle, studentId, studentName, reload }: GoalCardProps) {
  const { t, formatDate } = useI18n()
  const { user } = useAuth()
  const action = useApiAction()
  const [mode, setMode] = useState<Mode>('view')
  const isTeacher = user?.role === 'teacher'
  const day = (date: string) => formatDate(`${date}T00:00:00`)

  const done = async () => {
    setMode('view')
    await reload()
  }

  async function start() {
    if (await action.run('POST', `/support/goals/${goal.id}/start`)) await reload()
  }

  if (mode === 'revise') {
    return (
      <GoalForm
        studentId={studentId}
        studentName={studentName}
        circle={circle}
        goal={goal}
        onCancel={() => setMode('view')}
        onSaved={done}
      />
    )
  }

  const button = (step: SupportStep, label: MessageKey, primary = false) =>
    goal.can[step] && (
      <button
        type="button"
        onClick={() => (step === 'start' ? start() : setMode(step))}
        disabled={action.submitting}
        aria-label={`${t(label)}: ${goal.title}`}
        className={
          primary
            ? 'rounded-md bg-primary-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-800 disabled:opacity-60'
            : 'rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60'
        }
      >
        {t(label)}
      </button>
    )

  return (
    <article className="rounded-lg border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">{goal.title}</h2>
          <p className="text-sm text-neutral-600">
            {goal.proposed_by && t('support.proposedBy', { name: goal.proposed_by.name })}
            {goal.revision > 1 && ` · ${t('support.version', { revision: goal.revision })}`}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusStyle[goal.status]}`}>
          {t(`support.status.${goal.status}`)}
        </span>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {goal.student_preference && (
          <div className="sm:col-span-2">
            <dt className="font-medium text-neutral-700">{t('support.field.preference', { name: studentName })}</dt>
            <dd className="whitespace-pre-line text-neutral-900">{goal.student_preference}</dd>
          </div>
        )}
        <div className="sm:col-span-2">
          <dt className="font-medium text-neutral-700">{t('support.field.action')}</dt>
          <dd className="whitespace-pre-line text-neutral-900">{goal.action}</dd>
        </div>
        <div>
          <dt className="font-medium text-neutral-700">{t('support.field.responsible')}</dt>
          <dd className="text-neutral-900">{goal.responsible?.name ?? '—'}</dd>
        </div>
        <div>
          <dt className="font-medium text-neutral-700">{t('support.field.followUp')}</dt>
          <dd className="text-neutral-900">
            {day(goal.follow_up_on)}
            {goal.follow_up_due && (
              <span className="ml-2 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-800">
                {t('support.followUpDue')}
              </span>
            )}
          </dd>
        </div>
      </dl>

      {mode === 'view' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {button('agree', isTeacher ? 'support.recordAgreement' : 'support.agree', !isTeacher)}
          {button('start', 'support.start', true)}
          {button('review', 'support.review', true)}
          {button('complete', 'support.complete', true)}
          {button('continue', 'support.continue')}
          {button('comment', 'support.comment')}
          {button('revise', 'support.revise')}
          {button('close', 'support.close')}
        </div>
      )}

      {mode === 'agree' && (
        <StepForm
          goal={goal}
          step="agree"
          field="note"
          label={isTeacher ? 'support.step.agreeTeacher' : 'support.step.agreeGuardian'}
          hint={isTeacher ? 'support.step.agreeTeacherHint' : 'support.step.agreeGuardianHint'}
          required={isTeacher}
          submit={isTeacher ? 'support.recordAgreement' : 'support.agree'}
          onCancel={() => setMode('view')}
          onDone={done}
        />
      )}
      {mode === 'comment' && (
        <StepForm
          goal={goal}
          step="comment"
          field="body"
          label="support.step.comment"
          hint="support.step.commentHint"
          required
          submit="support.comment"
          onCancel={() => setMode('view')}
          onDone={done}
        />
      )}
      {mode === 'review' && (
        <StepForm
          goal={goal}
          step="review"
          field="evidence"
          label="support.step.review"
          hint="support.step.reviewHint"
          required
          submit="support.review"
          onCancel={() => setMode('view')}
          onDone={done}
        />
      )}
      {mode === 'complete' && (
        <StepForm
          goal={goal}
          step="complete"
          field="reflection"
          label="support.step.complete"
          hint="support.step.completeHint"
          required
          submit="support.complete"
          onCancel={() => setMode('view')}
          onDone={done}
        />
      )}
      {mode === 'continue' && (
        <StepForm
          goal={goal}
          step="continue"
          field="note"
          label="support.step.continue"
          hint="support.step.continueHint"
          withDate
          submit="support.continue"
          onCancel={() => setMode('view')}
          onDone={done}
        />
      )}
      {mode === 'close' && (
        <StepForm
          goal={goal}
          step="close"
          field="reason"
          label="support.step.close"
          hint="support.step.closeHint"
          required
          submit="support.close"
          onCancel={() => setMode('view')}
          onDone={done}
        />
      )}

      <div className="mt-3">
        <ErrorBanner message={action.error} />
      </div>

      <details className="mt-4 text-sm" open={goal.events.length <= 3}>
        <summary className="cursor-pointer font-medium text-neutral-700">
          {t('support.timeline', { count: goal.events.length })}
        </summary>
        <ol className="mt-2 space-y-2 border-l-2 border-neutral-200 pl-4">
          {goal.events.map((event, i) => (
            <TimelineItem key={i} event={event} />
          ))}
        </ol>
      </details>
    </article>
  )
}

function TimelineItem({ event }: { event: SupportEvent }) {
  const { t, formatDate, formatDateTime } = useI18n()
  const byTeacher = event.by?.role === 'teacher'
  const label =
    event.type === 'agreed' && byTeacher
      ? t('support.event.agreedRecorded')
      : event.type === 'continued' && event.details?.follow_up_on
        ? t('support.event.continued', { date: formatDate(`${event.details.follow_up_on.to}T00:00:00`) })
        : event.type === 'revised'
          ? t('support.event.revised', { revision: event.revision })
          : t(`support.event.${event.type}`)

  return (
    <li>
      <p className="text-neutral-600">
        {formatDateTime(event.at)} · {event.by ? `${event.by.name} (${t(`role.${event.by.role}`)})` : '—'}
      </p>
      <p className="font-medium text-neutral-900">{label}</p>
      {event.body && <p className="whitespace-pre-line text-neutral-800">{event.body}</p>}
      {event.type === 'revised' && event.details?.before?.action && (
        <p className="text-neutral-600">{t('support.event.before', { action: event.details.before.action })}</p>
      )}
    </li>
  )
}

interface StepFormProps {
  goal: SupportGoal
  step: SupportStep
  field: string
  label: MessageKey
  hint: MessageKey
  required?: boolean
  withDate?: boolean
  submit: MessageKey
  onCancel: () => void
  onDone: () => Promise<void>
}

/** One step with a text: agreement note, comment, evidence, reflection or reason. */
function StepForm({ goal, step, field, label, hint, required, withDate, submit, onCancel, onDone }: StepFormProps) {
  const { t } = useI18n()
  const action = useApiAction()
  const [text, setText] = useState('')
  const [date, setDate] = useState('')

  async function send(event: FormEvent) {
    event.preventDefault()
    const body: Record<string, string | number | null> = { [field]: text.trim() === '' ? null : text }
    // Agree to the version on screen, never to a revision not seen yet.
    if (step === 'agree') body.revision = goal.revision
    if (withDate) body.follow_up_on = date
    if (await action.run('POST', `/support/goals/${goal.id}/${step}`, body)) await onDone()
  }

  return (
    <form onSubmit={send} noValidate className="mt-4 space-y-3 rounded-md border border-primary-200 bg-primary-50 p-4">
      {withDate && (
        <TextField
          label={t('support.field.newFollowUp')}
          type="date"
          required
          value={date}
          errors={action.fieldErrors.follow_up_on}
          onChange={(e) => setDate(e.target.value)}
        />
      )}
      <TextAreaField
        label={t(label)}
        hint={t(hint)}
        required={required}
        rows={3}
        maxLength={2000}
        value={text}
        errors={action.fieldErrors[field]}
        onChange={(e) => setText(e.target.value)}
      />
      <ErrorBanner message={action.error} />
      <div className="flex flex-wrap gap-3">
        <PrimaryButton type="submit" disabled={action.submitting}>
          {t(submit)}
        </PrimaryButton>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-neutral-300 bg-white px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-100"
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
