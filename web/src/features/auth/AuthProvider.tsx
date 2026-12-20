import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, setUnauthorizedHandler } from '../../api/client'
import type { User } from '../../types/user'
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext'
import { fetchCurrentUser, login, logout } from './authApi'
import { tokenStorage } from './tokenStorage'
import { useSessionWatch } from './useSessionWatch'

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
  const [idleMinutes, setIdleMinutes] = useState<number | null>(null)
  const [sessionEnded, setSessionEnded] = useState(false)

  const clearSession = useCallback(
    (ended: boolean) => {
      tokenStorage.clear(token)
      setToken(null)
      setUser(null)
      setStatus('guest')
      setSessionEnded(ended)
    },
    [token],
  )
  const endSession = useCallback(() => clearSession(true), [clearSession])

  // Any 401 from an authenticated request means the token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler((refused) => {
      if (refused === token) endSession()
    })
    return () => setUnauthorizedHandler(null)
  }, [token, endSession])

  // Restore the session after a page reload.
  useEffect(() => {
    if (status !== 'loading' || !token) return

    let cancelled = false
    fetchCurrentUser(token)
      .then(({ data, session }) => {
        if (cancelled) return
        setIdleMinutes(session?.idle_minutes ?? null)
        setUser(data)
        setLastUserId(data.id)
        setStatus('authenticated')
      })
      .catch((error: unknown) => {
        if (!cancelled) clearSession(error instanceof ApiError && error.status === 401)
      })
    return () => {
      cancelled = true
    }
  }, [status, token, clearSession])

  const signIn = useCallback(async (email: string, password: string, remember: boolean) => {
    const { data, session } = await login(email, password, remember)
    tokenStorage.set(data.token)
    setToken(data.token)
    setUser(data.user)
    setLastUserId(data.user.id)
    setIdleMinutes(session?.idle_minutes ?? null)
    setSessionEnded(false)
    setStatus('authenticated')
    return data.user
  }, [])

  const leave = useCallback(
    async (ended: boolean) => {
      const current = token
      clearSession(ended)
      if (current) {
        // Revoke the token on the server too. The local session is already
        // cleared, so a network failure here does not keep the user signed in.
        await logout(current).catch(() => undefined)
      }
    },
    [token, clearSession],
  )
  const signOut = useCallback(() => leave(false), [leave])
  const signOutIdle = useCallback(() => void leave(true), [leave])
  useSessionWatch(token, idleMinutes, signOutIdle, endSession)

  const updateUser = useCallback<AuthContextValue['updateUser']>(
    (changes) => setUser((current) => current && { ...current, ...changes }),
    [],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, token, lastUserId, sessionEnded, signIn, signOut, updateUser }),
    [status, user, token, lastUserId, sessionEnded, signIn, signOut, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
