import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'
import { useI18n } from '../i18n/I18nContext'
import { errorMessage } from '../i18n/errors'

/** Laravel pagination metadata, present on paginated endpoints such as /students. */
export interface PageMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

interface ListResponse<T> {
  data: T[]
  meta?: PageMeta
  seen_as_of?: string
}

interface CollectionState<T> {
  items: T[]
  /** Null for endpoints that are not paginated. */
  meta: PageMeta | null
  /** When the server built the list, on lists with "new" badges (see useMarkSeen). */
  seenAsOf: string | null
  loading: boolean
  error: string | null
  /** Fetch the list again, e.g. after creating or deleting an item. */
  reload: () => Promise<void>
}


/**
 * Loads a `{ data: T[] }` list from the API with the signed-in user's token.
 * Pass the query string as part of `path`; changing it fetches again.
 */
export function useCollection<T>(path: string): CollectionState<T> {
  const { token } = useAuth()
  const [items, setItems] = useState<T[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [seenAsOf, setSeenAsOf] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const i18n = useI18n()
  // The failure itself, so its message follows a language switch.
  const [failure, setFailure] = useState<unknown>(null)

  const fetchList = useCallback(() => apiRequest<ListResponse<T>>(path, { token }), [path, token])

  const apply = useCallback((response: ListResponse<T>) => {
    setItems(response.data)
    setMeta(response.meta ?? null)
    setSeenAsOf(response.seen_as_of ?? null)
    setFailure(null)
  }, [])

  // A response that arrives after the path or token changed (or after
  // unmount) is ignored, so it cannot overwrite newer data.
  useEffect(() => {
    let stale = false
    fetchList()
      .then((response) => {
        if (!stale) apply(response)
      })
      .catch((err: unknown) => {
        if (!stale) setFailure(err)
      })
      .finally(() => {
        if (!stale) setLoading(false)
      })
    return () => {
      stale = true
    }
  }, [fetchList, apply])

  const reload = useCallback(async () => {
    try {
      apply(await fetchList())
    } catch (err) {
      setFailure(err)
    }
  }, [fetchList, apply])

  const error = failure === null ? null : errorMessage(failure, i18n)

  return { items, meta, seenAsOf, loading, error, reload }
}
