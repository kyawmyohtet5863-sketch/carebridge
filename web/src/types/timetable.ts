import type { MyCover } from './absences'
import type { Section, Subject } from './academic'
import type { TeacherAssignment } from './assignments'
import type { DayOff } from './calendar'

/** A lesson time, the same every school day. Times are 24-hour HH:MM. */
export interface LessonPeriod {
  id: number
  name: string
  starts_at: string
  ends_at: string
}

export interface TimetableLesson {
  id: number
  /** ISO weekday: 1 = Monday ... 7 = Sunday. */
  weekday: number
  lesson_period_id: number
  assignment_id: number
  section: Section
  subject: Subject
  teacher: { id: string; name: string }
  /** The assignment or the teacher's account was switched off. */
  needs_teacher: boolean
}

interface Week {
  /** ISO weekdays with school. */
  weekdays: number[]
  periods: LessonPeriod[]
  lessons: TimetableLesson[]
}

/** GET /timetable/sections/{id} */
export interface SectionTimetable extends Week {
  section: Section
  /** False for a closed school year. */
  editable: boolean
  /** Who can be planned in this class now. */
  assignments: TeacherAssignment[]
}

/** GET /timetable/teachers/{uuid} */
export interface TeacherTimetable extends Week {
  teacher: { id: string; name: string }
  /** The signed-in user may not see every class, so lessons may be missing. */
  limited: boolean
}

/** GET /timetable/day */
export interface DayTimetable {
  date: string
  day_off: DayOff | null
  limited: boolean
  periods: LessonPeriod[]
  /** `away` when the teacher is absent on this date: which absence, and who covers. */
  lessons: (TimetableLesson & { away: { absence_id: number; cover: { id: string; name: string } | null; cancelled: boolean } | null })[]
}

/** GET /my/timetable */
export interface MyTimetable extends Week {
  /** Today's ISO weekday at school. */
  today: number
  /** Lessons the teacher takes for absent colleagues, from today on. */
  covers: MyCover[]
  /** The days the teacher is recorded as away, from today on. */
  absences: { starts_on: string; ends_on: string }[]
}
