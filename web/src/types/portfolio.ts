import type { Section } from './academic'
import type { SharingRule } from './portfolioPolicy'
import type { ChildSummary } from './parent'
import type { UserRole } from './user'

export type PortfolioKind = 'activity' | 'interest' | 'achievement'
export type PortfolioContext = 'school' | 'home'
export type PortfolioStatus = 'draft' | 'shared' | 'withdrawn'

/** GET /portfolio/students */
export interface PortfolioStudent extends ChildSummary {
  section: Section | null
  /** Entries shared with the reader since they last opened this portfolio. */
  new_entries: number
}

/** Someone an entry can be shared with: a verified guardian or a current teacher. */
export interface CircleMember {
  id: string
  name: string
  role: 'guardian' | 'teacher'
  /** The relationship (e.g. "mother") or the subjects taught. */
  detail: string
}

/** The fields an author writes. */
export interface PortfolioContent {
  kind: PortfolioKind
  context: PortfolioContext
  occurred_on: string
  title: string
  observation: string
  interpretation: string | null
  student_words: string | null
  next_step: string | null
}

export interface PortfolioEntry extends PortfolioContent {
  id: string
  author: { name: string; role: UserRole }
  is_mine: boolean
  revision: number
  revised_at: string | null
  revision_reason: string | null
  /** Earlier shared versions the reader can open. */
  earlier_versions: number
  /** In the student's portfolio: shared or changed since the reader last looked. */
  is_new?: boolean
  shared_at: string | null
  // Only for the author's own entries:
  status?: PortfolioStatus
  was_shared?: boolean
  audience?: { id: string; name: string; role: UserRole }[]
  student_agreed_at?: string | null
  withdrawn_at?: string | null
  withdrawal_reason?: string | null
}

/** GET /portfolio/students/{id} */
export interface StudentPortfolio {
  student: ChildSummary
  circle: CircleMember[]
  /** The school's sharing rule. */
  sharing: SharingRule
  /** The school year in effect. */
  school_year: { name: string; starts_on: string; ends_on: string } | null
  entries: PortfolioEntry[]
  /** Send back to POST /seen once shown (useMarkSeen). */
  seen_as_of: string
}

/** GET /portfolio/entries/{id}/revisions: a version a revision replaced. */
export interface PortfolioRevision extends PortfolioContent {
  revision: number
  /** Why this version was made; null for the first. */
  reason: string | null
  made_at: string | null
  replaced_at: string
}
