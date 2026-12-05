import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, SelectField, TextAreaField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import type { CircleMember } from '../../types/portfolio'
import type { SupportGoal } from '../../types/support'

interface GoalFormProps {
  studentId: string
  studentName: string
  circle: CircleMember[]
  /** Present when revising. */
  goal?: SupportGoal
  onSaved: () => void | Promise<void>
  onCancel: () => void
}

/** Tomorrow-or-later is typical, but today is allowed; the server checks. */
function today(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

/**
 * Propose a goal, or revise one (planning report v1.1, section 5): the
 * student's preference, one realistic action, a responsible adult from the
 * circle and a follow-up date. A revision needs a reason and asks the family
 * to agree again.
 */
export function GoalForm({ studentId, studentName, circle, goal, onSaved, onCancel }: GoalFormProps) {
  const { t } = useI18n()
  const action = useApiAction()
  const [title, setTitle] = useState(goal?.title ?? '')
  const [preference, setPreference] = useState(goal?.student_preference ?? '')
  const [plan, setPlan] = useState(goal?.action ?? '')
  const [responsible, setResponsible] = useState(goal?.responsible?.id ?? '')
  const [followUp, setFollowUp] = useState(goal?.follow_up_on ?? '')
  const [reason, setReason] = useState('')
  const errors = action.fieldErrors

  async function save(event: FormEvent) {
    event.preventDefault()
    const body = {
      title,
      student_preference: preference.trim() === '' ? null : preference,
      action: plan,
      responsible,
      follow_up_on: followUp,
    }
    const saved = goal
      ? await action.run('POST', `/support/goals/${goal.id}/revise`, { ...body, reason })
      : await action.run('POST', `/support/students/${studentId}/goals`, body)
    if (saved) await onSaved()
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-neutral-900">
        {goal ? t('support.form.reviseTitle') : t('support.form.newTitle')}
      </h2>
      <p className="text-sm text-neutral-600">{goal ? t('support.form.reviseNote') : t('support.form.newNote')}</p>

      <TextField
        label={t('support.field.title')}
        required
        maxLength={200}
        value={title}
        errors={errors.title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <TextAreaField
        label={t('support.field.preference', { name: studentName })}
        hint={t('support.hint.preference')}
        rows={2}
        maxLength={1000}
        value={preference}
        errors={errors.student_preference}
        onChange={(e) => setPreference(e.target.value)}
      />
      <TextAreaField
        label={t('support.field.action')}
        hint={t('support.hint.action')}
        required
        rows={2}
        maxLength={1000}
        value={plan}
        errors={errors.action}
        onChange={(e) => setPlan(e.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t('support.field.responsible')}
          required
          value={responsible}
          errors={errors.responsible}
          onChange={(e) => setResponsible(e.target.value)}
        >
          <option value="">{t('common.select')}</option>
          {circle.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name} · {t(member.role === 'guardian' ? 'portfolio.share.guardian' : 'portfolio.share.teacher')}
              {member.detail ? ` (${member.detail})` : ''}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('support.field.followUp')}
          type="date"
          required
          min={today()}
          value={followUp}
          errors={errors.follow_up_on}
          onChange={(e) => setFollowUp(e.target.value)}
        />
      </div>
      {goal && (
        <TextAreaField
          label={t('support.field.reviseReason')}
          hint={t('support.hint.reviseReason')}
          required
          rows={2}
          maxLength={1000}
          value={reason}
          errors={errors.reason}
          onChange={(e) => setReason(e.target.value)}
        />
      )}

      <ErrorBanner message={action.error ?? errors.plan?.[0] ?? null} />
      <div className="flex flex-wrap gap-3">
        <PrimaryButton type="submit" disabled={action.submitting}>
          {goal ? t('support.form.saveRevision') : t('support.form.propose')}
        </PrimaryButton>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-neutral-300 px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-100"
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
