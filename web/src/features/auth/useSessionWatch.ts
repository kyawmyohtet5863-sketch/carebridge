import { useEffect } from 'react'
import { fetchCurrentUser } from './authApi'
import { LAST_ACTIVE_KEY, TOKEN_KEY } from './tokenStorage'

const CHECK_EVERY = 30_000
/** Moving between fields and scrolling fire many events; one note per 5 seconds is enough. */
const NOTE_EVERY = 5_000

const now = () => Date.now()
const lastActive = () => Number(localStorage.getItem(LAST_ACTIVE_KEY)) || 0

/**
 * Closes a page that was left open, so the next person at a shared computer
 * does not see it. The server ends the sign-in itself after the same time;
 * this only makes the screen follow.
 *
 * The time of the last use is shared by all tabs. While someone works on a
 * page without saving (a long form), the server is told now and then, so the
 * sign-in does not end under their hands.
 */
export function useSessionWatch(
  token: string | null,
  idleMinutes: number | null,
  onIdle: () => void,
  onEndedElsewhere: () => void,
) {
  useEffect(() => {
    if (!token || idleMinutes === null) return
    const limit = idleMinutes * 60_000
    const tellServerEvery = limit / 4
    let usedHere = now()
    let toldServer = usedHere
    localStorage.setItem(LAST_ACTIVE_KEY, String(usedHere))

    const tooLate = () => now() - lastActive() >= limit
    const tellServer = () => {
      if (usedHere > toldServer && now() - toldServer >= tellServerEvery) {
        toldServer = now()
        // A 401 ends the session (api/client); without a connection, the next check tries again.
        fetchCurrentUser(token).catch(() => undefined)
      }
    }
    const check = () => (tooLate() ? onIdle() : tellServer())

    const noteUse = () => {
      if (now() - usedHere < NOTE_EVERY) return
      // The first touch after a long break, e.g. when the computer wakes up, comes too late.
      if (tooLate()) return onIdle()
      usedHere = now()
      localStorage.setItem(LAST_ACTIVE_KEY, String(usedHere))
      tellServer()
    }

    // Signing out, or in as someone else, in one tab closes the others too.
    const otherTab = (event: StorageEvent) => {
      if ((event.key === TOKEN_KEY || event.key === null) && event.newValue !== token) onEndedElsewhere()
    }
    const shown = () => {
      if (document.visibilityState === 'visible') check()
    }

    const timer = window.setInterval(check, CHECK_EVERY)
    const uses = ['pointerdown', 'keydown', 'scroll'] as const
    uses.forEach((name) => window.addEventListener(name, noteUse, { capture: true, passive: true }))
    document.addEventListener('visibilitychange', shown)
    window.addEventListener('storage', otherTab)
    return () => {
      window.clearInterval(timer)
      uses.forEach((name) => window.removeEventListener(name, noteUse, { capture: true }))
      document.removeEventListener('visibilitychange', shown)
      window.removeEventListener('storage', otherTab)
    }
  }, [token, idleMinutes, onIdle, onEndedElsewhere])
}
