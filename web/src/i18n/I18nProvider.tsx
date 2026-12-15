import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'
import { useBranding } from '../features/branding/BrandingContext'
import { asLocale, I18nContext, type I18nValue, isMoment, type Locale, translate } from './I18nContext'
import { myanmarDate, myanmarDateTime } from './myanmarDates'

const STORAGE_KEY = 'carebridge.locale'

function readDeviceLocale(): Locale | null {
  try {
    return asLocale(localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

/**
 * Chooses the display language (planning report v1.1, section 7):
 * 1. a choice made just now with the language switch;
 * 2. the account's own preference (saved on the server);
 * 3. the last choice on this device;
 * 4. the school default; 5. English.
 *
 * Switching only re-renders. Nothing is remounted or refetched, so the
 * current page and anything typed into it stay as they were.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { user, status, token } = useAuth()
  const { timezone } = useBranding()
  const [deviceLocale, setDeviceLocale] = useState<Locale | null>(readDeviceLocale)
  const [guestSchoolLocale, setGuestSchoolLocale] = useState<Locale | null>(null)
  const [chosen, setChosen] = useState<{ userId: string | null; locale: Locale } | null>(null)

  // Signed-in users get the school default with GET /me; before signing in, ask for it.
  useEffect(() => {
    if (status !== 'guest') return
    let stale = false
    apiRequest<{ data: { default_locale: string } }>('/school')
      .then((response) => {
        if (!stale) setGuestSchoolLocale(asLocale(response.data.default_locale))
      })
      .catch(() => undefined) // English is a fine fallback.
    return () => {
      stale = true
    }
  }, [status])

  const userId = user?.id ?? null
  const locale: Locale =
    (chosen && chosen.userId === userId ? chosen.locale : null) ??
    asLocale(user?.locale) ??
    deviceLocale ??
    asLocale(user?.school_locale) ??
    guestSchoolLocale ??
    'en'

  // Before paint, so Myanmar text never shows for a frame in a Latin font.
  useLayoutEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback(
    (next: Locale) => {
      setChosen({ userId, locale: next })
      setDeviceLocale(next)
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // Private browsing: the choice still applies until the page is closed.
      }
      if (token) {
        // Remember it for this account on every device. A failure only means
        // the choice is not saved; the screen has already switched.
        apiRequest('/me', { method: 'PATCH', body: { locale: next }, token }).catch(() => undefined)
      }
    },
    [userId, token],
  )

  const value = useMemo<I18nValue>(() => {
    const atSchool = (input: string | Date) => (timezone && isMoment(input) ? { timeZone: timezone } : {})
    return {
      locale,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      formatDate: (input, options) =>
        locale === 'my'
          ? myanmarDate(input, options, atSchool(input).timeZone)
          : new Date(input).toLocaleDateString(undefined, { ...options, ...atSchool(input), numberingSystem: 'latn' }),
      formatDateTime: (input) =>
        locale === 'my'
          ? myanmarDateTime(input, atSchool(input).timeZone)
          : new Date(input).toLocaleString(undefined, { ...atSchool(input), numberingSystem: 'latn' }),
      // Swedish dates are written YYYY-MM-DD.
      today: () => new Date().toLocaleDateString('sv-SE', timezone ? { timeZone: timezone } : undefined),
    }
  }, [locale, setLocale, timezone])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
