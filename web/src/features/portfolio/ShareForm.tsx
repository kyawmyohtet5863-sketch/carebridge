import { type FormEvent, useId, useState } from 'react'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import type { CircleMember, PortfolioEntry } from '../../types/portfolio'

interface ShareFormProps {
  entry: PortfolioEntry
  circle: CircleMember[]
  studentName: string
  onSaved: () => void | Promise<void>
  onCancel: () => void
}

/**
 * Choose who sees an entry, from the student's verified guardians and current
 * teachers, and confirm the student agreed (planning report v1.1, section 5).
 * The form says plainly what withdrawing later can and cannot undo.
 */
export function ShareForm({ entry, circle, studentName, onSaved, onCancel }: ShareFormProps) {
  const { t } = useI18n()
  const action = useApiAction()
  const ids = useId()
  const [chosen, setChosen] = useState<string[]>(() =>
    entry.status === 'shared' ? (entry.audience ?? []).map((person) => person.id) : [],
  )
  const [agreed, setAgreed] = useState(false)
  const changing = entry.status === 'shared'

  const toggle = (id: string) =>
    setChosen((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))

  async function share(event: FormEvent) {
    event.preventDefault()
    const saved = await action.run('POST', `/portfolio/entries/${entry.id}/share`, {
      audience: chosen,
      student_agreed: agreed,
    })
    if (saved) await onSaved()
  }

  const audienceError = action.fieldErrors.audience?.[0] ?? null
  const agreementError = action.fieldErrors.student_agreed?.[0] ?? null
  const names = circle.filter((member) => chosen.includes(member.id)).map((member) => member.name)

  return (
    <form onSubmit={share} className="mt-4 space-y-4 rounded-md border border-primary-200 bg-primary-50 p-4">
      <fieldset>
        <legend className="text-sm font-semibold text-neutral-900">{t('portfolio.share.who')}</legend>
        <p className="text-xs text-neutral-700">{t('portfolio.share.whoHint')}</p>
        {circle.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-700">{t('portfolio.share.nobody')}</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {circle.map((member) => (
              <li key={member.id}>
                <label className="flex items-start gap-2 text-sm text-neutral-900">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={chosen.includes(member.id)}
                    onChange={() => toggle(member.id)}
                  />
                  <span>
                    {member.name}{' '}
                    <span className="text-neutral-600">
                      · {t(member.role === 'guardian' ? 'portfolio.share.guardian' : 'portfolio.share.teacher')}
                      {member.detail ? ` (${member.detail})` : ''}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {audienceError && (
          <p role="alert" className="mt-1 text-sm text-danger-700">
            {audienceError}
          </p>
        )}
      </fieldset>

      {names.length > 0 && (
        <p className="text-sm text-neutral-900" id={`${ids}-preview`}>
          {t('portfolio.share.preview', { names: names.join(t('common.listSeparator')) })}
        </p>
      )}

      <div>
        <label className="flex items-start gap-2 text-sm text-neutral-900">
          <input
            type="checkbox"
            className="mt-1"
            checked={agreed}
            aria-invalid={agreementError ? true : undefined}
            aria-describedby={agreementError ? `${ids}-agreement-error` : undefined}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>{t('portfolio.share.agreement', { name: studentName })}</span>
        </label>
        {agreementError && (
          <p id={`${ids}-agreement-error`} className="mt-1 text-sm text-danger-700">
            {agreementError}
          </p>
        )}
      </div>

      <p className="text-xs text-neutral-700">{t('portfolio.share.withdrawNote')}</p>

      <ErrorBanner message={action.error} />
      <div className="flex flex-wrap gap-3">
        <PrimaryButton type="submit" disabled={action.submitting || circle.length === 0}>
          {changing ? t('portfolio.share.saveAudience') : t('portfolio.share.submit')}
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
