import type { Section } from './academic'

/** GET /overview: what is waiting for this administrator. A part is null when they cannot handle it. */
export interface Overview {
  link_requests: { waiting: number; oldest_at: string | null } | null
  family_requests: { new: number; mine: number; oldest_at: string | null } | null
  reports: { section: Section; exam_period: { id: number; name: string }; submitted: number; oldest_at: string | null }[] | null
}
