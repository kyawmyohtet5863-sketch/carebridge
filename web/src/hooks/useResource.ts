import { useCallback, useEffect, useState } from 'react'
import { ApiError, apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'
import { useI18n } from '../i18n/I18nContext'
import { errorMessage } from '../i18n/errors'

export interface ResourceState<T> {
  data: T | null
  loading: boolean
  error: string | null
  /** HTTP status of the last failure, e.g. 404. */
  status: number | null
  reload: () => Promise<void>
}

/** Loads a single `{ data: T }` record from the API. */
export function useResource<T>(path: string): ResourceState<T> {
  const { token } = useAuth()
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const i18n = useI18n()
  // The failure itself, so its message follows a language switch.
  const [failure, setFailure] = useState<unknown>(null)
  const [status, setStatus] = useState<number | null>(null)

  const fetchOne = useCallback(() => apiRequest<{ data: T }>(path, { token }), [path, token])

  const fail = useCallback((err: unknown) => {
    setFailure(err)
    setStatus(err instanceof ApiError ? err.status : null)
  }, [])

  useEffect(() => {
    let stale = false
    fetchOne()
      .then((response) => {
        if (stale) return
        setData(response.data)
        setFailure(null)
        setStatus(null)
      })
      .catch((err: unknown) => {
        if (!stale) fail(err)
      })
      .finally(() => {
        if (!stale) setLoading(false)
      })
    return () => {
      stale = true
    }
  }, [fetchOne, fail])

  const reload = useCallback(async () => {
    try {
      setData((await fetchOne()).data)
      setFailure(null)
      setStatus(null)
    } catch (err) {
      fail(err)
    }
  }, [fetchOne, fail])

  const error = failure === null ? null : errorMessage(failure, i18n)

  return { data, loading, error, status, reload }
}
