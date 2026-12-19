import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../api/client'
import type { PublishedBranding } from '../../types/branding'
import { asBranding, asTimezone, BrandingContext, colorVariables } from './BrandingContext'

const STORAGE_KEY = 'carebridge.branding'
const TIMEZONE_KEY = 'carebridge.timezone'

function readSaved(): PublishedBranding | null {
  try {
    return asBranding(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return null
  }
}

function readTimezone(): string | null {
  try {
    return asTimezone(localStorage.getItem(TIMEZONE_KEY))
  } catch {
    return null
  }
}

/**
 * Shows the school's published name, logo and colours on every page, also
 * before signing in (planning report v1.1, section 6). Starts with the last
 * version this device saw, so the page does not change colour while loading
 * and keeps working when the request fails; the first time, with the app's own.
 * The same answer carries the school's timezone, kept in the same way.
 */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<PublishedBranding | null>(readSaved)
  const [timezone, setTimezone] = useState<string | null>(readTimezone)

  const refresh = useCallback(
    () =>
      apiRequest<{ data: { branding?: unknown; timezone?: unknown } }>('/school')
        .then((response) => {
          const zone = asTimezone(response.data.timezone)
          if (zone) {
            setTimezone(zone)
            localStorage.setItem(TIMEZONE_KEY, zone)
          }
          const latest = asBranding(response.data.branding)
          if (!latest) return
          setBranding(latest)
          localStorage.setItem(STORAGE_KEY, JSON.stringify(latest))
        })
        // Offline, or storage is off: keep what is on screen.
        .catch(() => undefined),
    [],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Before paint, on <html>, where the built-in tokens are set too.
  useLayoutEffect(() => {
    if (!branding) return
    const { style } = document.documentElement
    const variables = Object.entries(colorVariables(branding.colors))
    for (const [name, value] of variables) style.setProperty(name, String(value))
    const title = document.title
    document.title = branding.name
    return () => {
      for (const [name] of variables) style.removeProperty(name)
      document.title = title
    }
  }, [branding])

  const value = useMemo(() => ({ branding, timezone, refresh }), [branding, timezone, refresh])
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}
