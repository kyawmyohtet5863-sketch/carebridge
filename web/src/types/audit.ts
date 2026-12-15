import type { UserRole } from './user'

export type AuditCategory = 'accounts' | 'families' | 'school' | 'reports'

/** One governance event from GET /audit-log. */
export interface AuditEntry {
  id: number
  at: string
  /** `type.verb`, e.g. `subject.updated`. */
  action: string
  category: AuditCategory | null
  /** Null when the system made the change. */
  actor: { name: string; role: UserRole } | null
  /** The record in words, when it can still be named. */
  record: string | null
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
}
