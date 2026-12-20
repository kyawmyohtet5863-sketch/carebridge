import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, SelectField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { locales, useI18n } from '../../i18n/I18nContext'

interface SchoolSettings {
  default_locale: 'en' | 'my'
}

/**
 * /admin/settings/language: the school's default display language. Main
 * Admin, or a Sub-admin with settings.language (planning report v1.1, section 7).
 */
export function LanguageSettingsPage() {
  const { t } = useI18n()
  const settings = useResource<SchoolSettings>('/school')
  const save = useApiAction()
  const [choice, setChoice] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const value = choice ?? settings.data?.default_locale ?? ''

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    if (await save.run('PATCH', '/school', { default_locale: value })) {
      setSaved(true)
      await settings.reload()
    }
  }

  return (
    <section className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('settings.language.title')}</h1>
        <p className="mt-1 text-neutral-600">{t('settings.language.intro')}</p>
      </div>

      <ErrorBanner message={settings.error} />
      {settings.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
          <SelectField
            label={t('settings.language.field')}
            value={value}
            onChange={(e) => {
              setChoice(e.target.value)
              setSaved(false)
            }}
            errors={save.fieldErrors.default_locale}
          >
            {locales.map((l) => (
              <option key={l.code} value={l.code} lang={l.code}>
                {l.name}
              </option>
            ))}
          </SelectField>
          <div className="flex items-center gap-3">
            <PrimaryButton type="submit" disabled={save.submitting}>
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
      )}
    </section>
  )
}
