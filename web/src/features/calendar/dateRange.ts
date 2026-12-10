import type { I18nValue } from '../../i18n/I18nContext'

/** "12 Nov" or "24 Dec – 2 Jan 2027": one closure's days, in the reader's language. */
export function dateRange(range: { starts_on: string; ends_on: string }, formatDate: I18nValue['formatDate']): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
  const from = formatDate(`${range.starts_on}T00:00:00`, options)
  return range.starts_on === range.ends_on ? from : `${from} – ${formatDate(`${range.ends_on}T00:00:00`, options)}`
}
