import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, SelectField, TextAreaField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import type { PortfolioContent, PortfolioEntry } from '../../types/portfolio'

interface EntryFormProps {
  studentId: string
  studentName: string
  /** Absent for a new entry. */
  entry?: PortfolioEntry
  onSaved: () => void | Promise<void>
  onCancel: () => void
}

const blank: PortfolioContent = {
  kind: 'activity',
  context: 'school',
  occurred_on: '',
  title: '',
  observation: '',
  interpretation: null,
  student_words: null,
  next_step: null,
}

/** Today in the browser's time zone, for the date picker's limit. */
function today(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

/**
 * A new entry (saved as a private draft) or a change to one. What happened is
 * kept apart from what it might show (planning report v1.1, section 5).
 * Changing an entry that has been shared needs a reason its readers will see.
 */
export function EntryForm({ studentId, studentName, entry, onSaved, onCancel }: EntryFormProps) {
  const { t } = useI18n()
  const action = useApiAction()
  const [values, setValues] = useState<PortfolioContent>(() => (entry ? { ...entry } : { ...blank, occurred_on: today() }))
  const [reason, setReason] = useState('')
  const needsReason = Boolean(entry?.was_shared)
  const errors = action.fieldErrors

  const set = <K extends keyof PortfolioContent>(key: K, value: PortfolioContent[K]) =>
    setValues((current) => ({ ...current, [key]: value }))
  const optional = (value: string) => (value.trim() === '' ? null : value)

  async function save(event: FormEvent) {
    event.preventDefault()
    const body = {
      kind: values.kind,
      context: values.context,
      occurred_on: values.occurred_on,
      title: values.title,
      observation: values.observation,
      interpretation: optional(values.interpretation ?? ''),
      student_words: optional(values.student_words ?? ''),
      next_step: optional(values.next_step ?? ''),
      ...(needsReason ? { reason } : {}),
    }
    const saved = entry
      ? await action.run('PATCH', `/portfolio/entries/${entry.id}`, body)
      : await action.run('POST', `/portfolio/students/${studentId}/entries`, body)
    if (saved) await onSaved()
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5" noValidate>
      <h2 className="text-lg font-semibold text-neutral-900">
        {entry ? t('portfolio.form.editTitle') : t('portfolio.form.newTitle')}
      </h2>
      {!entry && <p className="text-sm text-neutral-600">{t('portfolio.form.draftNote')}</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={t('portfolio.field.kind')}
          value={values.kind}
          errors={errors.kind}
          onChange={(e) => set('kind', e.target.value as PortfolioContent['kind'])}
        >
          <option value="activity">{t('portfolio.kind.activity')}</option>
          <option value="interest">{t('portfolio.kind.interest')}</option>
          <option value="achievement">{t('portfolio.kind.achievement')}</option>
        </SelectField>
        <SelectField
          label={t('portfolio.field.context')}
          value={values.context}
          errors={errors.context}
          onChange={(e) => set('context', e.target.value as PortfolioContent['context'])}
        >
          <option value="school">{t('portfolio.context.school')}</option>
          <option value="home">{t('portfolio.context.home')}</option>
        </SelectField>
        <TextField
          label={t('portfolio.field.date')}
          type="date"
          required
          max={today()}
          value={values.occurred_on}
          errors={errors.occurred_on}
          onChange={(e) => set('occurred_on', e.target.value)}
        />
      </div>

      <TextField
        label={t('portfolio.field.title')}
        required
        maxLength={150}
        value={values.title}
        errors={errors.title}
        onChange={(e) => set('title', e.target.value)}
      />
      <TextAreaField
        label={t('portfolio.field.observation')}
        hint={t('portfolio.hint.observation')}
        required
        rows={3}
        maxLength={2000}
        value={values.observation}
        errors={errors.observation}
        onChange={(e) => set('observation', e.target.value)}
      />
      <TextAreaField
        label={t('portfolio.field.interpretation')}
        hint={t('portfolio.hint.interpretation')}
        rows={2}
        maxLength={1000}
        value={values.interpretation ?? ''}
        errors={errors.interpretation}
        onChange={(e) => set('interpretation', e.target.value)}
      />
      <TextAreaField
        label={t('portfolio.field.studentWords', { name: studentName })}
        hint={t('portfolio.hint.studentWords')}
        rows={2}
        maxLength={2000}
        value={values.student_words ?? ''}
        errors={errors.student_words}
        onChange={(e) => set('student_words', e.target.value)}
      />
      <TextAreaField
        label={t('portfolio.field.nextStep')}
        hint={t('portfolio.hint.nextStep')}
        rows={2}
        maxLength={1000}
        value={values.next_step ?? ''}
        errors={errors.next_step}
        onChange={(e) => set('next_step', e.target.value)}
      />
      {needsReason && (
        <TextAreaField
          label={t('portfolio.field.reason')}
          hint={t('portfolio.hint.reason')}
          required
          rows={2}
          maxLength={1000}
          value={reason}
          errors={errors.reason}
          onChange={(e) => setReason(e.target.value)}
        />
      )}

      <ErrorBanner message={action.error} />
      <div className="flex flex-wrap gap-3">
        <PrimaryButton type="submit" disabled={action.submitting}>
          {action.submitting ? t('common.saving') : entry ? t('common.save') : t('portfolio.form.saveDraft')}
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
