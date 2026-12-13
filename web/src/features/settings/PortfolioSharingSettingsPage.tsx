import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, SelectField, TextAreaField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { PortfolioPolicy, Preselect, SharingRule } from '../../types/portfolioPolicy'

type Translate = ReturnType<typeof useI18n>['t']

/** The rule in words: whom authors may share with, and who is ticked in advance. */
function describe(rule: SharingRule, t: Translate): string[] {
  if (!rule.guardians && !rule.teachers) return [t('portfolioSharing.rule.paused')]
  const who = rule.guardians && rule.teachers ? 'both' : rule.guardians ? 'family' : 'teachers'
  return [t(`portfolioSharing.rule.${who}`), t(`portfolioSharing.preselected.${rule.preselect}`)]
}

/**
 * /admin/settings/portfolio: whom teachers and families may share growth
 * entries with, and who is ticked in advance (planning report v1.1, section
 * 6). Main Admin only, always with a reason. It governs sharing from now on;
 * it gives nobody access to entries.
 */
export function PortfolioSharingSettingsPage() {
  const { t, formatDateTime } = useI18n()
  const policy = useResource<PortfolioPolicy>('/portfolio-policy')
  const save = useApiAction()
  const [form, setForm] = useState<SharingRule | null>(null)
  const [reason, setReason] = useState('')
  const [saved, setSaved] = useState(false)

  const current = policy.data
  const rule = form ?? (current ? { guardians: current.guardians, teachers: current.teachers, preselect: current.preselect } : null)
  const paused = rule ? !rule.guardians && !rule.teachers : false

  const change = (next: Partial<SharingRule>) => {
    if (!rule) return
    const merged = { ...rule, ...next }
    // Nobody to tick in advance who may not be chosen.
    if (merged.preselect === 'family' && !merged.guardians) merged.preselect = 'none'
    setForm(merged)
    setSaved(false)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!rule) return
    const body = {
      share_with_guardians: rule.guardians,
      share_with_teachers: rule.teachers,
      preselect: paused ? 'none' : rule.preselect,
      reason,
    }
    if (await save.run('PUT', '/portfolio-policy', body)) {
      setForm(null)
      setReason('')
      setSaved(true)
      await policy.reload()
    }
  }

  return (
    <section className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('portfolioSharing.title')}</h1>
        <p className="mt-1 text-neutral-600">{t('portfolioSharing.intro')}</p>
      </div>

      <ErrorBanner message={policy.error} />
      {policy.loading && !current ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        current &&
        rule && (
          <>
            <div
              className={`rounded-lg border p-4 ${
                !current.guardians && !current.teachers
                  ? 'border-warning-300 bg-warning-50 text-warning-900'
                  : 'border-neutral-200 bg-white text-neutral-800'
              }`}
            >
              <h2 className="text-sm font-semibold">{t('portfolioSharing.now')}</h2>
              {describe(current, t).map((line) => (
                <p key={line} className="mt-1">
                  {line}
                </p>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
              <fieldset>
                <legend className="font-semibold text-neutral-900">{t('portfolioSharing.who')}</legend>
                <p className="mt-1 text-sm text-neutral-600">{t('portfolioSharing.whoHelp')}</p>
                <label className="mt-3 flex items-start gap-2 text-sm text-neutral-900">
                  <input type="checkbox" className="mt-1" checked={rule.guardians} onChange={(e) => change({ guardians: e.target.checked })} />
                  <span>{t('portfolioSharing.family')}</span>
                </label>
                <label className="mt-2 flex items-start gap-2 text-sm text-neutral-900">
                  <input type="checkbox" className="mt-1" checked={rule.teachers} onChange={(e) => change({ teachers: e.target.checked })} />
                  <span>{t('portfolioSharing.teachers')}</span>
                </label>
                {paused && (
                  <p role="note" className="mt-3 rounded-md bg-warning-50 p-3 text-sm text-warning-900">
                    {t('portfolioSharing.pauseNote')}
                  </p>
                )}
              </fieldset>

              {!paused && (
                <div>
                <SelectField
                  label={t('portfolioSharing.preselect')}
                  value={rule.preselect}
                  onChange={(e) => change({ preselect: e.target.value as Preselect })}
                  errors={save.fieldErrors.preselect}
                >
                  <option value="none">{t('portfolioSharing.preselect.none')}</option>
                  {rule.guardians && <option value="family">{t('portfolioSharing.preselect.family')}</option>}
                  <option value="everyone">{t('portfolioSharing.preselect.everyone')}</option>
                </SelectField>
                <p className="mt-1 text-xs text-neutral-600">{t('portfolioSharing.preselectHelp')}</p>
                </div>
              )}
              {paused && save.fieldErrors.preselect && (
                <p role="alert" className="text-sm text-danger-700">
                  {save.fieldErrors.preselect[0]}
                </p>
              )}

              <TextAreaField
                label={t('portfolioSharing.reason')}
                value={reason}
                maxLength={500}
                rows={2}
                onChange={(e) => {
                  setReason(e.target.value)
                  setSaved(false)
                }}
                errors={save.fieldErrors.reason}
              />
              <p className="text-xs text-neutral-600">{t('portfolioSharing.fromNow')}</p>
              <div className="flex items-center gap-3">
                <PrimaryButton type="submit" disabled={save.submitting}>
                  {t('portfolioSharing.save')}
                </PrimaryButton>
                {saved && (
                  <p role="status" className="text-sm text-primary-800">
                    {t('common.saved')}
                  </p>
                )}
              </div>
              <ErrorBanner message={save.error} />
            </form>

            <div className="text-sm">
              <h2 className="font-semibold text-neutral-900">{t('portfolioSharing.history')}</h2>
              {current.changes.length === 0 ? (
                <p className="mt-1 text-neutral-600">{t('portfolioSharing.noHistory')}</p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {current.changes.map((c) => (
                    <li key={c.id}>
                      <p className="font-medium text-neutral-900">{describe(c, t).join(' ')}</p>
                      <p className="wrap-anywhere text-neutral-800">{c.reason}</p>
                      <p className="text-neutral-600">
                        {c.changed_by} · {formatDateTime(c.changed_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )
      )}
    </section>
  )
}
