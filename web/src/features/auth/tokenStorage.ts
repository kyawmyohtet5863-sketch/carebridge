/**
 * Where the Sanctum bearer token is kept between page reloads.
 *
 * localStorage is readable by any script on the page, so an XSS bug could leak
 * the token. Keep third-party scripts out of the app, and consider moving to
 * Sanctum's cookie-based SPA authentication before production.
 */

export const TOKEN_KEY = 'carebridge.token'
/** When the app was last used, in any tab (useSessionWatch). */
export const LAST_ACTIVE_KEY = 'carebridge.lastActive'

export const tokenStorage = {
  get(): string | null {
    return localStorage.getItem(TOKEN_KEY)
  },
  set(token: string) {
    localStorage.setItem(TOKEN_KEY, token)
  },
  /** Leaves a newer sign-in from another tab alone. */
  clear(token: string | null) {
    if (localStorage.getItem(TOKEN_KEY) === token) localStorage.removeItem(TOKEN_KEY)
  },
}
