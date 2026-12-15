import type { MessageKey } from '../../i18n/en'

/**
 * The name of an ISO weekday (1 = Monday ... 7 = Sunday). Translated here
 * because browsers do not bring Myanmar weekday names.
 */
export const weekdayKey = (day: number) => `weekday.${day}` as MessageKey

/** The ISO weekday of a YYYY-MM-DD date. */
export const isoWeekday = (date: string) => new Date(`${date}T00:00:00`).getDay() || 7
