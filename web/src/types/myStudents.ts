import type { Section } from './academic'

/** A student the signed-in teacher teaches now. */
export interface MyStudentSummary {
  id: string
  student_number: string
  name: string
  section: Section | null
}

/** GET /my/students */
export interface MyStudentRow extends MyStudentSummary {
  /** Verified family members with an active account. */
  family_count: number
}

/** GET /my/students/{id} */
export interface MyStudent {
  student: MyStudentSummary
  your_subjects: string[]
  family: { name: string; relationship: string; verified_on: string | null }[]
  teachers: { name: string; subjects: string; is_you: boolean }[]
  attendance: { from: string; to: string; totals: Record<'present' | 'absent' | 'late' | 'leave', number> }
  support: { open: number; waiting_for_agreement: number; past_follow_up: number }
  portfolio: { yours: number; shared_with_you: number }
}
