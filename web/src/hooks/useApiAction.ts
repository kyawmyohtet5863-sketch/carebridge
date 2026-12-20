import { useCallback, useMemo, useState } from 'react'
import { apiRequest } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'
import { useI18n } from '../i18n/I18nContext'
import { errorMessage, fieldErrorMessages } from '../i18n/errors'

/** GET is for one-off lookups that report errors like a form, e.g. finding a student by number. */
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * Runs a create, update, or delete request and keeps the errors in a shape forms can show:
 * `fieldErrors` for 422 validation errors, `error` for everything else (e.g. 409 "in use").
 * Messages are worked out when shown, so they follow a language switch.
 */
export function useApiAction() {
  const { token } = useAuth()
  const i18n = useI18n()
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  const run = useCallback(
    /**
     * Resolves to `{ data }` on success (data is null for 204 responses), or null on failure.
     * `handled` may take care of an error itself (return true), e.g. a conflict
     * the page shows row by row; it is then not shown as `error`.
     */
    async <T = unknown>(
      method: Method,
      path: string,
      body?: unknown,
      handled?: (err: unknown) => boolean,
    ): Promise<{ data: T } | null> => {
      setSubmitting(true)
      setFailure(null)
      try {
        return { data: await apiRequest<T>(path, { method, body, token }) }
      } catch (err) {
        if (!handled?.(err)) setFailure(err)
        return null
      } finally {
        setSubmitting(false)
      }
    },
    [token],
  )

  const reset = useCallback(() => setFailure(null), [])

  const fieldErrors = useMemo(() => fieldErrorMessages(failure, i18n), [failure, i18n])
  // 422 errors are shown next to their fields instead.
  const isValidation = Object.keys(fieldErrors).length > 0
  const error = failure === null || isValidation ? null : errorMessage(failure, i18n)

  return { run, submitting, error, fieldErrors, reset }
}
