/**
 * Small typed wrapper around fetch for the Laravel API.
 * Follows docs/API_CONVENTIONS.md: JSON in and out, `{ message, code, errors, error_codes }` on failure.
 */

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1'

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
  /** Sent as JSON, or as it is when it is FormData (file uploads). */
  body?: unknown
  token?: string | null
}

let unauthorizedHandler: ((token: string) => void) | null = null

/**
 * Called whenever an authenticated request comes back 401 (token expired or revoked),
 * so the app can clear the session and send the user to the login page. It gets the
 * refused token: a late answer to an old one must not end a newer session.
 */
export function setUnauthorizedHandler(handler: ((token: string) => void) | null) {
  unauthorizedHandler = handler
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const isForm = options.body instanceof FormData
  // For a form, the browser sets the type itself, with the boundary between its parts.
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: isForm ? (options.body as FormData) : options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  // 204 No Content (e.g. logout) has no body.
  const payload = response.status === 204 ? null : await response.json().catch(() => null)

  if (!response.ok) throw failure(response, payload, options.token)

  return payload as T
}

/**
 * Downloads a file (e.g. a report PDF) with the user's token. Errors come
 * back as JSON like every other request and throw the same ApiError.
 */
export async function apiDownload(path: string, token: string | null): Promise<{ blob: Blob; filename: string | null }> {
  const headers: Record<string, string> = { Accept: 'application/pdf, application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${API_URL}${path}`, { headers })
  if (!response.ok) throw failure(response, await response.json().catch(() => null), token)

  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? null
  return { blob: await response.blob(), filename }
}

/** The `{ message, code, errors, error_codes }` error body (docs/API_CONVENTIONS.md). */
interface ErrorBody {
  message?: string
  code?: string
  errors?: Record<string, string[]>
  error_codes?: Record<string, string[]>
}

function failure(response: Response, payload: ErrorBody | null, token?: string | null): ApiError {
  if (response.status === 401 && token) unauthorizedHandler?.(token)

  return new ApiError(
    response.status,
    payload?.message ?? `Request failed with status ${response.status}`,
    payload?.errors ?? {},
    payload?.code ?? null,
    payload?.error_codes ?? {},
    payload && typeof payload === 'object' ? { ...payload } : {},
  )
}
