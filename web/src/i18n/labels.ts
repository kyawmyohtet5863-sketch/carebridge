import { createElement, Fragment, type ReactNode } from 'react'
import { isMessageKey, type I18nValue } from './I18nContext'

/**
 * The reader's-language label for a value the API sends as a stable code
 * (a capability, a verification method...). A code the client does not know
 * yet falls back to the server's English label, then to the code itself.
 */
export function codeLabel(
  t: I18nValue['t'],
  prefix: string,
  code: string | null | undefined,
  fallback?: string | null,
): string {
  if (!code) return fallback ?? ''
  const key = `${prefix}${code}`
  return isMessageKey(key) ? t(key) : (fallback ?? code)
}

/**
 * Fills `{name}` placeholders with React elements (a link, bold text...), so
 * a sentence keeps its own word order in every language. Pass the template
 * from `t(key)` without vars.
 */
export function interpolate(template: string, vars: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/g).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1]
    const value = name !== undefined && Object.hasOwn(vars, name) ? vars[name] : part
    return createElement(Fragment, { key: index }, value)
  })
}
