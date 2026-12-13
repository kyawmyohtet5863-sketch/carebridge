import type { Section } from './academic'

export type AssignmentCopyStatus = 'new' | 'exists' | 'teacher_inactive'

/** GET /assignment-copies: the from section's active assignments and what copying does with each. */
export interface AssignmentCopyPreview {
  from: Section
  to: Section
  assignments: { teacher: { id: string; name: string }; subject: { id: number; name: string }; status: AssignmentCopyStatus }[]
}

export interface AssignmentCopyResult extends AssignmentCopyPreview {
  created: number
}
