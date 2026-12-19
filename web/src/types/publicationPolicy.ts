/** GET /publication-policy: may someone publish a report they prepared themselves? */
export interface PublicationPolicy {
  allows_own_reports: boolean
  /** Every change, newest first. Empty while the default applies. */
  changes: {
    id: number
    allows_own_reports: boolean
    reason: string
    changed_by: string | null
    changed_at: string
  }[]
}
