import { ApiError } from '../api/client'
import { isMessageKey, type I18nValue } from './I18nContext'

/**
 * API errors in the user's language. The API sends a stable `code` (and
 * `error_codes` per field) with English `message` text:
 * - English: the server's message, which is usually more specific.
 * - Myanmar: the translation of the code, or the English message if that
 *   code has no translation yet.
 */
export function errorMessage(err: unknown, { locale, t }: Pick<I18nValue, 'locale' | 't'>): string {
  if (!(err instanceof ApiError)) return t('error.network')
  if (locale === 'en') return err.message
  const key = `error.${err.code}`
  return err.code && isMessageKey(key) ? t(key) : err.message
}

/** Field errors from a 422 response, translated the same way. */
export function fieldErrorMessages(
  err: unknown,
  { locale, t }: Pick<I18nValue, 'locale' | 't'>,
): Record<string, string[]> {
  if (!(err instanceof ApiError) || err.status !== 422) return {}
  if (locale === 'en') return err.errors

  return Object.fromEntries(
    Object.entries(err.errors).map(([field, messages]) => {
      const codes = err.errorCodes[field] ?? []
      return [
        field,
        messages.map((message, i) => {
          const key = `validation.${codes[i] ?? codes[0] ?? ''}`
          return isMessageKey(key) ? t(key) : message
        }),
      ]
    }),
  )
}
