import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { setUnauthorizedHandler } from '../../api/client'
import type { User } from '../../types/user'
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext'
import { fetchCurrentUser, login, logout } from './authApi'
import { tokenStorage } from './tokenStorage'

/**
 * Holds the signed-in user for the whole app.
 *
 * On start-up, a stored token is checked with GET /me. The user's role always
 * comes from the server, never from anything the browser stored, so editing
 * localStorage cannot change what the user is allowed to see.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => tokenStorage.get())
  const [user, setUser] = useState<User | null>(null)
  const [lastUserId, setLastUserId] = useState<string | null>(null)
  const [status, setStatus] = useState<AuthStatus>(() => (tokenStorage.get() ? 'loading' : 'guest'))

  const clearSession = useCallback(() => {
    tokenStorage.clear()
    setToken(null)
    setUser(null)
    setStatus('guest')
  }, [])

  // Any 401 from an authenticated request means the token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler(clearSession)
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  // Restore the session after a page reload.
  useEffect(() => {
    const stored = tokenStorage.get()
    if (!stored) return

    let cancelled = false
    fetchCurrentUser(stored)
      .then(({ data }) => {
        if (cancelled) return
        setUser(data)
        setLastUserId(data.id)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!cancelled) clearSession()
      })
    return () => {
      cancelled = true
    }
  }, [clearSession])

  const signIn = useCallback(async (email: string, password: string) => {
    const { data } = await login(email, password)
    tokenStorage.set(data.token)
    setToken(data.token)
    setUser(data.user)
    setLastUserId(data.user.id)
    setStatus('authenticated')
    return data.user
  }, [])

  const signOut = useCallback(async () => {
    const current = token
    clearSession()
    if (current) {
      // Revoke the token on the server too. The local session is already
      // cleared, so a network failure here does not keep the user signed in.
      await logout(current).catch(() => undefined)
    }
  }, [token, clearSession])

  const updateUser = useCallback<AuthContextValue['updateUser']>(
    (changes) => setUser((current) => current && { ...current, ...changes }),
    [],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, token, lastUserId, signIn, signOut, updateUser }),
    [status, user, token, lastUserId, signIn, signOut, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
