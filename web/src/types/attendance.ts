import type { Section } from './academic'
import type { DayOff } from './calendar'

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
  /** Send back when saving; null when nothing is saved. */
  version: string | null
  /** Changing this row is a correction of an earlier day and needs a reason. */
  needs_reason: boolean
  /** Saved on an earlier day, and the signed-in user may only take attendance, not correct it. */
  locked: boolean
  has_history: boolean
}

/** What is saved for one student on one day (history and conflicts). */
export interface AttendanceValues {
  status: AttendanceStatus
  remarks: string | null
}

/** GET /attendance: one section's register for one day. */
export interface AttendanceRegister {
  section: Section
  date: string
  /** The school's own date today: attendance cannot be taken after it. */
  today: string
  /** False when the signed-in user may not change this date. */
  editable: boolean
  /** Why there is no school on this date, or null on a school day. */
  day_off: DayOff | null
  /** An earlier school year: only the Main Admin corrects it, with a reason. */
  year_closed: boolean
  students: RegisterStudent[]
}
