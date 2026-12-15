import type { I18nValue } from '../../i18n/I18nContext'
import type { MessageKey } from '../../i18n/en'

/**
 * The name of an ISO weekday (1 = Monday ... 7 = Sunday). Translated here
 * because browsers do not bring Myanmar weekday names.
 */
export const weekdayKey = (day: number) => `weekday.${day}` as MessageKey

/** The ISO weekday of a YYYY-MM-DD date. */
export const isoWeekday = (date: string) => new Date(`${date}T00:00:00`).getDay() || 7

/** "Tuesday, November 10, 2026" */
export const dayLabel = (date: string, t: I18nValue['t'], formatDate: I18nValue['formatDate']) =>
  `${t(weekdayKey(isoWeekday(date)))}, ${formatDate(`${date}T00:00:00`, { month: 'long', day: 'numeric', year: 'numeric' })}`
