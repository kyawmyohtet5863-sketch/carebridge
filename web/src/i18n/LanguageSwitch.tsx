import { locales, useI18n } from './I18nContext'

/**
 * English / မြန်မာ, on every page. Switching keeps the page and anything typed.
 * `leading-7`: Myanmar letters are taller than the usual small-text line.
 */
export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n()

  return (
    <div role="group" aria-label={t('language.label')} className="flex rounded-md border border-neutral-300 text-sm">
      {locales.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          aria-pressed={locale === l.code}
          onClick={() => setLocale(l.code)}
          className={`px-2.5 py-1 leading-7 first:rounded-l-md last:rounded-r-md ${
            locale === l.code ? 'bg-primary-700 font-medium text-white' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          {l.name}
        </button>
      ))}
    </div>
  )
}
