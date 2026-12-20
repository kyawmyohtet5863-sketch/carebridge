import type { LinkStudent } from './links'

export const requestTypes = ['correction', 'conversation'] as const
export type FamilyRequestType = (typeof requestTypes)[number]

export const requestTopics = ['profile', 'attendance', 'report', 'support', 'other'] as const
export type FamilyRequestTopic = (typeof requestTopics)[number]

export type FamilyRequestStatus = 'submitted' | 'in_progress' | 'resolved' | 'withdrawn'
export type FamilyRequestOutcome = 'corrected' | 'arranged' | 'declined'

/** GET /my/requests: a guardian's own requests. */
export interface MyFamilyRequest {
  id: string
  student: { id: string; name: string }
  type: FamilyRequestType
  topic: FamilyRequestTopic
  related_on: string | null
  details: string
  status: FamilyRequestStatus
  submitted_at: string
  /** Who at the school is handling it; null until someone takes it. */
  owner: string | null
  outcome: FamilyRequestOutcome | null
  response: string | null
  resolved_at: string | null
  /** GET /my/requests: answered since the guardian last looked. */
  is_new?: boolean
}

/** GET /family-requests: the school's view. */
export interface FamilyRequest extends MyFamilyRequest {
  student: Omit<LinkStudent, 'date_of_birth'>
  guardian: { name: string }
  is_mine: boolean
  /** How this kind of request can be resolved. */
  outcomes: FamilyRequestOutcome[]
  /** The school handed it to a teacher. */
  owner_is_teacher: boolean
  /** Administrators' detail view only: teachers who teach the student now, who it can be handed to. */
  teachers?: { id: string; name: string }[]
}
