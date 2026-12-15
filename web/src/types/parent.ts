import type { Section, Subject } from './academic'
import type { AttendanceStatus } from './attendance'
import type { DayOff } from './calendar'
import type { LessonPeriod } from './timetable'
import type { AttendanceCounts, GradeBand } from './results'
import type { FamilyRequestStatus } from './requests'

/** GET /my/children */
export interface Child {
  id: string
  student_number: string
  name: string
  relationship: string | null
  is_active: boolean
  section: Section | null
  published_reports_count: number
  /** Reports whose latest version this guardian has not confirmed receiving. */
  new_reports_count: number
  /** Agreed support goals still open, soonest follow-up first. */
  next_steps: NextStep[]
  /** Proposed support goals waiting for this guardian's answer. */
  goals_to_answer: number
  /** Growth entries shared with this guardian since they last opened the child's portfolio. */
  new_entries: number
  /** Answers to their requests about this child since they last opened their requests. */
  new_answers: number
}

/** One agreed support goal, as the family home shows it. */
export interface NextStep {
  id: string
  title: string
  action: string
  responsible: string | null
  /** The guardian reading this is the one who takes this step. */
  responsible_is_you: boolean
  follow_up_on: string | null
  status: 'agreed' | 'active' | 'reviewed'
}

export interface ChildSummary {
  id: string
  student_number: string
  name: string
}

export interface ReportMark {
  code: string
  name: string
  mark: number | null
  not_assessed: boolean
  max_mark: number
}

/** GET /my/children/{id}/reports */
export interface ChildReports {
  student: ChildSummary
  reports: {
    id: string
    exam_period: { name: string; starts_on: string; ends_on: string }
    revision: number
    published_at: string | null
    /** When this guardian confirmed the latest version. */
    received_at: string | null
    /** From an earlier school year. */
    archived: boolean
    academic_year: string
    /** The marks as published in the latest version. */
    subjects: ReportMark[]
  }[]
}

/** GET /my/children/{id}/reports/{reportId}: the published snapshot. */
export interface PublishedReport {
  id: string
  revision: number
  published_at: string
  published_by: string
  student: ChildSummary
  section: { class: string; name: string; academic_year: string }
  exam_period: { name: string; starts_on: string; ends_on: string }
  subjects: { code: string; name: string; mark: number | null; not_assessed: boolean; max_mark: number; grade: string | null; comment: string | null }[]
  /** What the grades meant when this version was published; empty without grades. */
  grade_bands: GradeBand[]
  general_comment: string | null
  attendance: AttendanceCounts
  /** Set when this version corrects an earlier one. */
  correction: { reason: string | null; replaces_revision: number; replaces_published_at: string } | null
  /** When this guardian confirmed receiving this version. */
  received_at: string | null
  /** From an earlier school year. */
  archived: boolean
  /** The newest version; higher than `revision` when an earlier version is shown. */
  latest_revision: number
  revisions: { revision: number; published_at: string; correction_reason: string | null }[]
}

/** GET /my/children/{id}/attendance?month=YYYY-MM */
export interface ChildAttendance {
  student: ChildSummary
  month: string
  totals: AttendanceCounts
  days: { date: string; status: AttendanceStatus }[]
  /** Holidays and closures this month. */
  closures: { name: string; starts_on: string; ends_on: string }[]
}

/** One lesson on one date. Never says that a teacher is away, or why. */
export interface FamilyLesson {
  period: LessonPeriod
  subject: Subject
  /** Null while the school has no teacher for this lesson. */
  teacher: string | null
  cover_teacher: string | null
  cancelled: boolean
}

/** GET /my/children/{id}/timetable?week=this|next */
export interface ChildTimetable {
  student: ChildSummary
  /** Null when the child is in no class now. */
  section: Section | null
  /** Today at school. */
  today: string
  days: { date: string; day_off: DayOff | null; lessons: FamilyLesson[] }[]
}

/** GET /my/children/{id}/profile: what the school records, for the family to check. */
export interface ChildProfile {
  id: string
  student_number: string
  name: string
  /** A plain date (YYYY-MM-DD), or null when the school has not recorded it. */
  date_of_birth: string | null
  is_active: boolean
  section: Section | null
  /** Every class the child has been in, newest year first. */
  classes: Section[]
  /** This guardian's own link; other family members' links are not shown. */
  link: { relationship: string; verified_on: string | null; expires_on: string | null }
  teachers: { name: string; subjects: string }[]
  /** This guardian's profile corrections still open, oldest first. */
  open_corrections: { id: string; details: string; status: FamilyRequestStatus; submitted_at: string }[]
}
