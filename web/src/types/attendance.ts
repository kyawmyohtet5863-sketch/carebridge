import type { Section } from './academic'

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave'

/** In register order. Labels: `attendance.status.<value>` in src/i18n. */
export const attendanceStatuses: AttendanceStatus[] = ['present', 'absent', 'late', 'leave']

export interface RegisterStudent {
  id: string
  student_number: string
  name: string
  /** Null when attendance has not been taken for this student yet. */
  status: AttendanceStatus | null
  remarks: string | null
  recorded_by: string | null
  recorded_at: string | null
}

/** GET /attendance: one section's register for one day. */
export interface AttendanceRegister {
  section: Section
  date: string
  /** False when the signed-in user may no longer change this date. */
  editable: boolean
  students: RegisterStudent[]
}
