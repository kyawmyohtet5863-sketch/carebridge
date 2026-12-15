import type { Section, Subject } from './academic'
import type { LessonPeriod } from './timetable'

interface Person {
  id: string
  name: string
}

/** The days a teacher is away, both included. */
interface AbsenceSummary {
  id: number
  teacher: Person
  starts_on: string
  ends_on: string
  /** For administrators of the whole school only; null for everyone else. */
  note: string | null
}

/** GET /teacher-absences */
export interface Absence extends AbsenceSummary {
  lessons: number
  /** Covered or cancelled. */
  covered: number
}

/** A free teacher, and whether they already teach this class or subject. */
export interface FreeTeacher extends Person {
  knows: 'class' | 'subject' | null
}

export interface LessonToCover {
  date: string
  lesson_period_id: number
  section: Section
  subject: Subject
  cover: Person | null
  /** The lesson does not take place. */
  cancelled: boolean
  /** False for a day that is over. */
  open: boolean
  free: FreeTeacher[]
}

/** GET /teacher-absences/{id} */
export interface AbsenceDetail extends AbsenceSummary {
  /** The signed-in user may change the last day or remove the absence. */
  editable: boolean
  /** The signed-in user may not see every class, so lessons may be missing. */
  limited: boolean
  periods: LessonPeriod[]
  lessons: LessonToCover[]
}

/** A lesson the signed-in teacher takes for an absent colleague. */
export interface MyCover {
  date: string
  period: LessonPeriod
  section: Section
  subject: Subject
  for_teacher: string
}
