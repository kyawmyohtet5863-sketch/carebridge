/** Who is ticked in advance when an author shares an entry. */
export type Preselect = 'none' | 'family' | 'everyone'

/** The school's portfolio sharing rule, as authors receive it with a student's portfolio. */
export interface SharingRule {
  guardians: boolean
  teachers: boolean
  preselect: Preselect
}

/** GET /portfolio-policy */
export interface PortfolioPolicy extends SharingRule {
  /** Every change, newest first. Empty while the default applies. */
  changes: (SharingRule & { id: number; reason: string; changed_by: string | null; changed_at: string })[]
}
