import { translate } from './I18nContext'
import type { MessageKey } from './en'

/**
 * Dates in Burmese, written here because most browsers bring no Burmese date
 * names and would quietly show English ones. Western digits, as everywhere in
 * the app. Like the rest of the Myanmar text, a draft until a Myanmar speaker
 * has reviewed it.
 */
export const MONTHS = [
  'ဇန်နဝါရီ',
  'ဖေဖော်ဝါရီ',
  'မတ်',
  'ဧပြီ',
  'မေ',
  'ဇွန်',
  'ဇူလိုင်',
  'ဩဂုတ်',
  'စက်တင်ဘာ',
  'အောက်တိုဘာ',
  'နိုဝင်ဘာ',
  'ဒီဇင်ဘာ',
]
/** Only for a month on its own, such as under a chart: in a sentence "ဒီ" also reads as "this". */
const SHORT_MONTHS = ['ဇန်', 'ဖေ', 'မတ်', 'ဧ', 'မေ', 'ဇွန်', 'ဇူ', 'ဩ', 'စက်', 'အောက်', 'နို', 'ဒီ']
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** What the clock and calendar show at that moment, in `timeZone` or on this device. */
function read(value: string | Date, timeZone?: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(value))
  return Object.fromEntries(parts.map((p) => [p.type, p.value]))
}

/** "16/12/2026", or with named parts "2026 ဒီဇင်ဘာ 16", as `options` asks. */
export function myanmarDate(value: string | Date, options: Intl.DateTimeFormatOptions = {}, timeZone?: string): string {
  const at = read(value, timeZone)
  const { weekday, year, month, day, hour } = options
  if (!weekday && !year && !month && !day && !hour) return `${at.day}/${at.month}/${at.year}`

  const names = month === 'short' && !day && !year && !weekday ? SHORT_MONTHS : MONTHS
  const date = [year && at.year, month && names[Number(at.month) - 1], day && at.day].filter(Boolean).join(' ')
  const dayName = weekday && translate('my', `weekday.${WEEKDAYS.indexOf(at.weekday) + 1}` as MessageKey)
  return [[dayName, date].filter(Boolean).join('၊ '), hour && `${at.hour}:${at.minute}`].filter(Boolean).join(' ')
}

/** "16/12/2026 15:05:09" */
export function myanmarDateTime(value: string | Date, timeZone?: string): string {
  const at = read(value, timeZone)
  return `${at.day}/${at.month}/${at.year} ${at.hour}:${at.minute}:${at.second}`
}
