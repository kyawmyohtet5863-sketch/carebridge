import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, SelectField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { SchoolTimezone } from '../../types/schoolTimezone'
import { useBranding } from '../branding/BrandingContext'

/** "2026-11-10T02:30:00+06:30" as that clock shows it, whatever the reader's own timezone. */
const wallClock = (now: string) => now.slice(0, 19)
const offset = (now: string) => (now.endsWith('+00:00') ? 'UTC' : `UTC${now.slice(19)}`)

/**
 * /admin/settings/timezone: which clock the school lives by. Main Admin only.
 * Shows what a change would do before saving it (planning report v1.1, section 6).
 */
export function TimezoneSettingsPage() {
  const { t, formatDate } = useI18n()
  const { refresh } = useBranding()
  const settings = useResource<SchoolTimezone>('/school/timezone')
  const save = useApiAction()
  const [choice, setChoice] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const data = settings.data
  const value = choice ?? data?.timezone ?? ''
  const now = (id: string) => data?.options.find((o) => o.id === id)?.now
  const currentNow = data && now(data.timezone)
  const nextNow = now(value)
  const changed = data !== null && value !== data.timezone
  const clock = (iso: string) =>
    formatDate(wallClock(iso), { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    if (await save.run('PUT', '/school/timezone', { timezone: value })) {
      setChoice(null)
      setSaved(true)
      // Every page shows times in the new timezone straight away.
      await Promise.all([settings.reload(), refresh()])
    }
  }

  return (
    <section className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('timezone.title')}</h1>
        <p className="mt-1 text-neutral-600">{t('timezone.intro')}</p>
      </div>

      <ErrorBanner message={settings.error} />
      {settings.loading && !data ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        data && (
          <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
            <SelectField
              label={t('timezone.field')}
              value={value}
              onChange={(e) => {
                setChoice(e.target.value)
                setSaved(false)
              }}
              errors={save.fieldErrors.timezone}
            >
              {data.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id.replaceAll('_', ' ')} ({offset(o.now)})
                </option>
              ))}
            </SelectField>

            {currentNow && <p className="text-sm text-neutral-800">{t('timezone.now', { time: clock(currentNow) })}</p>}
            {changed && currentNow && nextNow && (
              <div role="note" className="rounded-md border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-900">
                <p className="font-medium">{t('timezone.preview', { time: clock(nextNow) })}</p>
                {currentNow.slice(0, 10) !== nextNow.slice(0, 10) && <p className="mt-1">{t('timezone.dayChanges')}</p>}
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>{t('timezone.effectToday')}</li>
                  <li>{t('timezone.effectShown')}</li>
                  <li>{t('timezone.effectKept')}</li>
                </ul>
              </div>
            )}

            <div className="flex items-center gap-3">
              <PrimaryButton type="submit" disabled={save.submitting || !changed}>
                {t('common.save')}
              </PrimaryButton>
              {saved && (
                <p role="status" className="text-sm text-primary-800">
                  {t('common.saved')}
                </p>
              )}
            </div>
            <ErrorBanner message={save.error} />
          </form>
        )
      )}
    </section>
  )
}
