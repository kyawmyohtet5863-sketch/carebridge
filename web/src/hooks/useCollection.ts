import { useCallback, useEffect, useState } from 'react'
import { ApiError, apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'

interface CollectionState<T> {
  items: T[]
  loading: boolean
  error: string | null
  /** Fetch the list again, e.g. after creating or deleting an item. */
  reload: () => Promise<void>
}

const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : 'Could not reach the server.')

/** Loads a `{ data: T[] }` list from the API with the signed-in user's token. */
export function useCollection<T>(path: string): CollectionState<T> {
  const { token } = useAuth()
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchList = useCallback(() => apiRequest<{ data: T[] }>(path, { token }), [path, token])

  // Initial load. A response that arrives after the path or token changed
  // (or after unmount) is ignored, so it cannot overwrite newer data.
  useEffect(() => {
    let stale = false
    fetchList()
      .then((response) => {
        if (stale) return
        setItems(response.data)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!stale) setError(errorMessage(err))
      })
      .finally(() => {
        if (!stale) setLoading(false)
      })
    return () => {
      stale = true
    }
  }, [fetchList])

  const reload = useCallback(async () => {
    try {
      const response = await fetchList()
      setItems(response.data)
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [fetchList])

  return { items, loading, error, reload }
}
