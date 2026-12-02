import type { Section, Subject } from './academic'

export interface TeacherAssignment {
  id: number
  is_active: boolean
  /** Present on the admin endpoint. */
  teacher?: { id: string; name: string }
  section: Section
  subject: Subject
  /** Number of students enrolled in the section (on /my/assignments). */
  student_count: number | null
}
