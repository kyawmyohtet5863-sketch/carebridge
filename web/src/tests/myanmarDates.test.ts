import { describe, expect, it } from 'vitest'
import { myanmarDate, myanmarDateTime } from '../i18n/myanmarDates'

describe('Burmese dates', () => {
  const day = '2026-12-21T00:00:00'

  it('names the month and weekday in Burmese with Western digits', () => {
    expect(myanmarDate(day, { day: 'numeric', month: 'short' })).toBe('ဒီဇင်ဘာ 21')
    expect(myanmarDate(day, { day: 'numeric', month: 'long', year: 'numeric' })).toBe('2026 ဒီဇင်ဘာ 21')
    expect(myanmarDate(day, { month: 'long', year: 'numeric' })).toBe('2026 ဒီဇင်ဘာ')
    expect(myanmarDate(day, { weekday: 'long', day: 'numeric', month: 'long' })).toBe('တနင်္လာနေ့၊ ဒီဇင်ဘာ 21')
    expect(myanmarDate('2026-12-27T00:00:00', { weekday: 'short' })).toBe('တနင်္ဂနွေနေ့')
    expect(myanmarDate('2026-09-01T00:00:00', { month: 'short' })).toBe('စက်')
  })

  it('writes a plain date day first', () => {
    expect(myanmarDate(day)).toBe('21/12/2026')
  })

  it("shows a moment on the school's clock", () => {
    const late = '2026-12-15T20:30:05Z'
    expect(myanmarDateTime(late, 'Asia/Yangon')).toBe('16/12/2026 03:00:05')
    expect(myanmarDateTime(late, 'UTC')).toBe('15/12/2026 20:30:05')
    expect(myanmarDate('2026-12-15T17:30:00Z', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }, 'Asia/Yangon')).toBe(
      'ဗုဒ္ဓဟူးနေ့၊ ဒီဇင်ဘာ 16 00:00',
    )
  })

  it('never shows an English month or weekday', () => {
    for (let month = 1; month <= 12; month++) {
      const date = `2026-${String(month).padStart(2, '0')}-0${(month % 7) + 1}T00:00:00`
      expect(myanmarDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })).not.toMatch(/[a-z]|undefined/i)
    }
  })
})
