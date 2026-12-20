import type { MyCover } from './absences'
import type { DayOff } from './calendar'

/** The section fields GET /my/today sends: enough to name it and link to it. */
export interface TodaySection {
  id: number
  name: string
  class: { id: number; name: string; grade_level: number }
  academic_year: { id: number; name: string }
}

/** GET /my/today: the teacher's unfinished work in their own classes. */
export interface TeacherToday {
  date: string
  /** Why there is no school today, or null. */
  day_off: DayOff | null
  /** Lessons of absent colleagues the teacher takes today. */
  covers: MyCover[]
  /** School days in the correction window with students not marked yet. */
  attendance: { section: TodaySection; days: { date: string; missing: number }[] }[]
  /** Students with no mark yet in the teacher's subject for the current period. */
  marks: { section: TodaySection; subject: { id: number; name: string }; exam_period: { id: number; name: string }; missing: number }[]
  /** Reports returned for correction, and drafts ready to submit. */
  reports: { kind: 'returned' | 'ready'; section: TodaySection; exam_period: { id: number; name: string }; count: number }[]
  /** Family requests handed to the teacher and not answered yet. */
  family_requests: number
}
