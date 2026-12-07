import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../api/client'
import type { PublishedBranding } from '../../types/branding'
import { asBranding, BrandingContext, colorVariables } from './BrandingContext'

const STORAGE_KEY = 'carebridge.branding'

function readSaved(): PublishedBranding | null {
  try {
    return asBranding(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return null
  }
}

/**
 * Shows the school's published name, logo and colours on every page, also
 * before signing in (planning report v1.1, section 6). Starts with the last
 * version this device saw, so the page does not change colour while loading
 * and keeps working when the request fails; the first time, with the app's own.
 */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<PublishedBranding | null>(readSaved)

  const refresh = useCallback(
    () =>
      apiRequest<{ data: { branding?: unknown } }>('/school')
        .then((response) => {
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

  const value = useMemo(() => ({ branding, refresh }), [branding, refresh])
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}
