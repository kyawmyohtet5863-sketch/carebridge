import type { Section } from './academic'

/** GET /enrollment-moves: the "from" section's active students and where each already is in the target year. */
export interface EnrollmentMovePreview {
  from: Section
  to: Section
  students: { id: string; student_number: string; name: string; in_target_year: Section | null }[]
}

/** POST /enrollment-moves: what changed, and the preview as it is now. */
export interface EnrollmentMoveResult extends EnrollmentMovePreview {
  enrolled: number
  moved: number
  unchanged: number
}
