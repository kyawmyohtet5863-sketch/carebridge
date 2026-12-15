import type { ChildSummary } from './parent'
import type { CircleMember } from './portfolio'
import type { UserRole } from './user'

export type SupportGoalStatus = 'proposed' | 'agreed' | 'active' | 'reviewed' | 'completed' | 'closed'

export type SupportStep = 'agree' | 'comment' | 'start' | 'review' | 'continue' | 'complete' | 'revise' | 'close'

export type SupportEventType =
  | 'proposed'
  | 'agreed'
  | 'commented'
  | 'started'
  | 'reviewed'
  | 'continued'
  | 'revised'
  | 'completed'
  | 'closed'

export interface SupportPerson {
  id: string
  name: string
  role: UserRole
}

export interface SupportEvent {
  type: SupportEventType
  by: SupportPerson | null
  at: string
  body: string | null
  /** revised: { before: {...} }; continued: { follow_up_on: { from, to } } */
  details: {
    before?: Record<string, string | null>
    follow_up_on?: { from: string; to: string }
  } | null
  revision: number
}

export interface SupportGoal {
  id: string
  title: string
  student_preference: string | null
  action: string
  responsible: SupportPerson | null
  follow_up_on: string
  /** Active and past its follow-up date: waiting for a review. */
  follow_up_due: boolean
  status: SupportGoalStatus
  revision: number
  proposed_by: SupportPerson | null
  created_at: string
  /** What the signed-in user may do now; the server checks again. */
  can: Record<SupportStep, boolean>
  events: SupportEvent[]
}

/** GET /support/students/{id} */
export interface StudentSupport {
  student: ChildSummary
  circle: CircleMember[]
  can_propose: boolean
  goals: SupportGoal[]
}
