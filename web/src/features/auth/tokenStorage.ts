/**
 * Where the Sanctum bearer token is kept between page reloads.
 *
 * localStorage is readable by any script on the page, so an XSS bug could leak
 * the token. Keep third-party scripts out of the app, and consider moving to
 * Sanctum's cookie-based SPA authentication before production.
 */

const TOKEN_KEY = 'carebridge.token'

export const tokenStorage = {
  get(): string | null {
    return localStorage.getItem(TOKEN_KEY)
  },
  set(token: string) {
    localStorage.setItem(TOKEN_KEY, token)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
  },
}
