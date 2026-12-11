import { createContext, useContext } from 'react'
import { en, type MessageKey } from './en'
import { my } from './my'

/** The confirmed interface languages (planning report v1.1, section 7). */
export type Locale = 'en' | 'my'

export const locales: { code: Locale; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'my', name: 'မြန်မာ' },
]

export const asLocale = (value: unknown): Locale | null => (value === 'en' || value === 'my' ? value : null)

export const isMessageKey = (key: string): key is MessageKey => Object.hasOwn(en, key)

/** Whether a value names a moment rather than a plain date or local time. */
export const isMoment = (value: string | Date) => value instanceof Date || /(Z|[+-]\d{2}:\d{2})$/.test(value)

export type Vars = Record<string, string | number>

/** The text for `key` in `locale`, falling back to English when a translation is missing. */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const template = (locale === 'my' ? my[key] : undefined) ?? en[key]
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : placeholder,
  )
}

export interface I18nValue {
  locale: Locale
  /** Show the app in another language. Saved to the account when signed in. */
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, vars?: Vars) => string
  /**
   * Dates in the current language, with Western digits so they match marks and
   * IDs. A moment (with Z or an offset) is shown as the school's clock had it;
   * a plain date, such as "2026-12-19T00:00:00", is that date everywhere.
   */
  formatDate: (value: string | Date, options?: Intl.DateTimeFormatOptions) => string
  /** Date and time in the current language, at the school, with Western digits. */
  formatDateTime: (value: string | Date) => string
  /** Today at the school, as YYYY-MM-DD, for date pickers. The server decides. */
  today: () => string
}

export const I18nContext = createContext<I18nValue | null>(null)

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>')
  return value
}
