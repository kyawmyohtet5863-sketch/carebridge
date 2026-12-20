import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, TextAreaField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { PublicationPolicy } from '../../types/publicationPolicy'

/**
 * /admin/settings/publishing: whether someone may publish a report they
 * prepared themselves. Main Admin only, always with a reason (planning report
 * v1.1, section 5). The server applies the rule; this page only changes it.
 */
export function PublishingSettingsPage() {
  const { t, formatDateTime } = useI18n()
  const policy = useResource<PublicationPolicy>('/publication-policy')
  const save = useApiAction()
  const [reason, setReason] = useState('')
  const [saved, setSaved] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!policy.data) return
    setSaved(false)
    if (await save.run('PUT', '/publication-policy', { allows_own_reports: !policy.data.allows_own_reports, reason })) {
      setReason('')
      setSaved(true)
      await policy.reload()
    }
  }

  return (
    <section className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('publishing.title')}</h1>
        <p className="mt-1 text-neutral-600">{t('publishing.intro')}</p>
      </div>

      <ErrorBanner message={policy.error} />
      {policy.loading && !policy.data ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        policy.data && (
          <>
            <div
              className={`rounded-lg border p-4 ${
                policy.data.allows_own_reports ? 'border-warning-300 bg-warning-50 text-warning-900' : 'border-neutral-200 bg-white text-neutral-800'
              }`}
            >
              <h2 className="text-sm font-semibold">{t('publishing.now')}</h2>
              <p className="mt-1">{t(policy.data.allows_own_reports ? 'publishing.allowed' : 'publishing.notAllowed')}</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
              <div>
                <h2 className="font-semibold text-neutral-900">
                  {t(policy.data.allows_own_reports ? 'publishing.stopTitle' : 'publishing.allowTitle')}
                </h2>
                <p className="mt-1 text-sm text-neutral-600">
                  {t(policy.data.allows_own_reports ? 'publishing.stopHelp' : 'publishing.allowHelp')}
                </p>
              </div>
              <TextAreaField
                label={t('publishing.reason')}
                value={reason}
                maxLength={500}
                rows={2}
                onChange={(e) => {
                  setReason(e.target.value)
                  setSaved(false)
                }}
                errors={save.fieldErrors.reason ?? save.fieldErrors.allows_own_reports}
              />
              <div className="flex items-center gap-3">
                <PrimaryButton type="submit" disabled={save.submitting}>
                  {t(policy.data.allows_own_reports ? 'publishing.stopButton' : 'publishing.allowButton')}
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
              <h2 className="font-semibold text-neutral-900">{t('publishing.history')}</h2>
              {policy.data.changes.length === 0 ? (
                <p className="mt-1 text-neutral-600">{t('publishing.noHistory')}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {policy.data.changes.map((change) => (
                    <li key={change.id}>
                      <p className="font-medium text-neutral-900">
                        {t(change.allows_own_reports ? 'publishing.changedToAllowed' : 'publishing.changedToNotAllowed')}
                      </p>
                      <p className="wrap-anywhere text-neutral-800">{change.reason}</p>
                      <p className="text-neutral-600">
                        {change.changed_by} · {formatDateTime(change.changed_at)}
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
