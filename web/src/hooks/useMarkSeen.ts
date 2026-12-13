import { useEffect } from 'react'
import { apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'

type Seen = { topic: 'requests' } | { topic: 'portfolio'; student: string }

/**
 * Tells the server the reader has looked at a list, as it was when the server
 * built it (`asOf`, the list's `seen_as_of`), so "new" badges clear next
 * time. Nothing shown changes now, and a failure only leaves the badges on.
 */
export function useMarkSeen(seen: Seen | null, asOf: string | null | undefined) {
  const { token } = useAuth()
  const key = seen ? JSON.stringify(seen) : null

  useEffect(() => {
    if (!key || !asOf) return
    apiRequest('/seen', { method: 'POST', body: { ...JSON.parse(key), as_of: asOf }, token }).catch(() => {})
  }, [key, asOf, token])
}
