import { useCallback, useState } from 'react'
import { ApiError, apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'

/** GET is for one-off lookups that report errors like a form, e.g. finding a student by number. */
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * Runs a create, update, or delete request and keeps the errors in a shape forms can show:
 * `fieldErrors` for 422 validation errors, `error` for everything else (e.g. 409 "in use").
 */
export function useApiAction() {
  const { token } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})

  const run = useCallback(
    /** Resolves to `{ data }` on success (data is null for 204 responses), or null on failure. */
    async <T = unknown>(method: Method, path: string, body?: unknown): Promise<{ data: T } | null> => {
      setSubmitting(true)
      setError(null)
      setFieldErrors({})
      try {
        return { data: await apiRequest<T>(path, { method, body, token }) }
      } catch (err) {
        if (err instanceof ApiError && err.status === 422) {
          setFieldErrors(err.errors)
        } else {
          setError(err instanceof ApiError ? err.message : 'Could not reach the server.')
        }
        return null
      } finally {
        setSubmitting(false)
      }
    },
    [token],
  )

  const reset = useCallback(() => {
    setError(null)
    setFieldErrors({})
  }, [])

  return { run, submitting, error, fieldErrors, reset }
}
