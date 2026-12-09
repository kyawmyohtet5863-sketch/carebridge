import { useLayoutEffect, useSyncExternalStore } from 'react'
import type { Theme } from '../../types/user'
import { useAuth } from '../auth/AuthContext'

/** Also read by the script in index.html, which sets the theme before the first paint. */
const STORAGE_KEY = 'carebridge.theme'

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)')

function subscribeToDevice(onChange: () => void) {
  const query = darkQuery()
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

function readSaved(): Theme | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : null
  } catch {
    return null
  }
}

/**
 * Shows every page in the account's own light or dark choice (planning report
 * v1.1, section 6), or the device's setting when it has none. Before signing
 * in, the last account's choice on this device. The colours themselves are in
 * styles/tokens.css, under `data-theme`.
 */
export function useTheme() {
  const { user } = useAuth()
  const deviceIsDark = useSyncExternalStore(subscribeToDevice, () => darkQuery()?.matches ?? false)
  const choice = user ? (user.theme ?? null) : readSaved()
  const theme = choice ?? (deviceIsDark ? 'dark' : 'light')

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const signedIn = user !== null
  useLayoutEffect(() => {
    if (!signedIn) return
    try {
      if (choice) localStorage.setItem(STORAGE_KEY, choice)
      else localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Storage is off: the next page load starts with the device's setting.
    }
  }, [signedIn, choice])
}
