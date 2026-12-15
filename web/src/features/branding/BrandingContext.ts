import { createContext, type CSSProperties, useContext } from 'react'
import type { BrandColors, PublishedBranding } from '../../types/branding'

export interface BrandingValue {
  /** Null until a school's branding is known: use the name, logo and colours built into the app. */
  branding: PublishedBranding | null
  /** The school's timezone; null until it is known. Use formatDate and formatDateTime from useI18n, which follow it. */
  timezone: string | null
  /** Fetch the published branding and timezone again, e.g. right after changing them. */
  refresh: () => Promise<void>
}

export const BrandingContext = createContext<BrandingValue | null>(null)

export function useBranding(): BrandingValue {
  const value = useContext(BrandingContext)
  if (!value) throw new Error('useBranding must be used inside <BrandingProvider>')
  return value
}

/**
 * The school's colours for styles/tokens.css, which turns them into `bg-primary-700`
 * and friends in light and dark. For <html>, or an element with its own `data-theme`.
 */
export function colorVariables(colors: BrandColors): CSSProperties & Record<`--${string}`, string> {
  return Object.fromEntries(
    Object.entries(colors).flatMap(([role, scale]) =>
      Object.entries(scale).map(([shade, hex]) => [`--brand-${role}-${shade}`, hex]),
    ),
  )
}

/** A timezone this browser knows; null otherwise, so dates fall back to the device's clock. */
export function asTimezone(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return value
  } catch {
    return null
  }
}

const shades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']

/**
 * Branding from the API or this device's storage, rebuilt from only the parts
 * the app knows and with every value checked; null if anything is off.
 */
export function asBranding(value: unknown): PublishedBranding | null {
  const input = value as Partial<PublishedBranding> | null | undefined
  if (typeof input?.version !== 'number' || typeof input.name !== 'string') return null

  const colors: BrandColors = { primary: {}, accent: {} }
  for (const role of ['primary', 'accent'] as const) {
    for (const shade of shades) {
      const hex = input.colors?.[role]?.[shade]
      if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/.test(hex)) return null
      colors[role][shade] = hex
    }
  }
  const logo = typeof input.logo === 'string' && /^\/school\/logo\/[0-9a-f]{64}$/.test(input.logo) ? input.logo : null
  return { version: input.version, name: input.name, colors, logo }
}
