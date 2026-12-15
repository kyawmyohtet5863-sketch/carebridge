/**
 * Small typed wrapper around fetch for the Laravel API.
 * Follows docs/API_CONVENTIONS.md: JSON in and out, `{ message, code, errors, error_codes }` on failure.
 */

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1'

export class ApiError extends Error {
  readonly status: number
  /** English messages per field (422). */
  readonly errors: Record<string, string[]>
  /** Stable code for the whole error, e.g. "not_found"; translate it with i18n/errors. */
  readonly code: string | null
  /** Stable codes per field, e.g. { email: ['auth.failed'] }. */
  readonly errorCodes: Record<string, string[]>
  /** The whole error body, for errors that carry more, e.g. `conflicts` with code "record_changed". */
  readonly details: Record<string, unknown>

  constructor(
    status: number,
    message: string,
    errors: Record<string, string[]> = {},
    code: string | null = null,
    errorCodes: Record<string, string[]> = {},
    details: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
    this.code = code
    this.errorCodes = errorCodes
    this.details = details
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string | null
}

let unauthorizedHandler: (() => void) | null = null

/**
 * Called whenever an authenticated request comes back 401 (token expired or revoked),
 * so the app can clear the session and send the user to the login page.
 */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  // 204 No Content (e.g. logout) has no body.
  const payload = response.status === 204 ? null : await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401 && options.token) unauthorizedHandler?.()

    throw new ApiError(
      response.status,
      payload?.message ?? `Request failed with status ${response.status}`,
      payload?.errors ?? {},
      payload?.code ?? null,
      payload?.error_codes ?? {},
      payload && typeof payload === 'object' ? payload : {},
    )
  }

  return payload as T
}
