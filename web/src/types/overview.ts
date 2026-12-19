import type { Section } from './academic'

/** GET /overview: what is waiting for this administrator. A part is null when they cannot handle it. */
export interface Overview {
  /** Lessons of absent teachers that nobody covers yet, from today on. */
  cover: { lessons: number; first_on: string | null } | null
  link_requests: { waiting: number; oldest_at: string | null } | null
  family_requests: { new: number; mine: number; oldest_at: string | null } | null
  /** Support goals past their follow-up date (a date, not a moment). */
  support: { past_follow_up: number; earliest_follow_up_on: string | null } | null
  reports: { section: Section; exam_period: { id: number; name: string }; submitted: number; oldest_at: string | null }[] | null
}
