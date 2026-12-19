import type { AcademicYear, Section, Subject } from './academic'

export interface ExamPeriod {
  id: number
  name: string
  starts_on: string
  ends_on: string
  max_mark: number
  /** The school's grades for this period, highest first; empty when it uses marks only. */
  grade_bands: GradeBand[]
  academic_year?: AcademicYear
}

/** One of a school's grades: given from `min_percent` of the maximum mark. */
export interface GradeBand {
  grade: string
  min_percent: number
  meaning: string | null
}

export type ReportStatus = 'draft' | 'submitted' | 'returned' | 'published' | 'archived'

export interface MarkSheetStudent {
  id: string
  student_number: string
  name: string
  mark: number | null
  /** Recorded as not assessed: no mark, and not a zero. */
  not_assessed: boolean
  comment: string | null
  entered_by: string | null
  /** Null until something has been saved for this student in this exam period. */
  report_status: ReportStatus | null
  /** False once the student's report is submitted or published. */
  editable: boolean
  /** Send back when saving; null when nothing is saved. */
  version: string | null
  /** Changing this row is a correction of an earlier day and needs a reason. */
  needs_reason: boolean
  has_history: boolean
}

/** One student's mark and subject comment (history and conflicts). */
export interface MarkValues {
  mark: number | null
  /** Missing in history recorded before "not assessed" existed. */
  not_assessed?: boolean
  comment: string | null
}

/** GET /results: one subject's marks for one section and exam period. */
export interface MarkSheet {
  section: Section
  subject: Subject
  exam_period: ExamPeriod
  /** An earlier school year: marks change only on a report the Main Admin reopened. */
  year_closed: boolean
  students: MarkSheetStudent[]
}

/** GET /monthly-reports: progress for every student in a section. */
export interface ReportList {
  section: Section
  exam_period: ExamPeriod
  subjects_required: number
  students: {
    id: string
    student_number: string
    name: string
    /** Required subjects with a mark or recorded as not assessed. */
    marks_entered: number
    report: { id: string; status: ReportStatus; revision: number } | null
    /** Current guardians who confirmed receiving the latest published version; null when nothing is published. */
    receipts: { confirmed: number; guardians: number } | null
  }[]
}

export interface ReportSubjectRow {
  subject: Subject
  mark: number | null
  not_assessed: boolean
  max_mark: number
  /** From the period's grade bands; null without bands, mark, or when not assessed. */
  grade: string | null
  entered_by: string | null
  comment: string | null
  comment_by: string | null
}

export interface AttendanceCounts {
  present: number
  absent: number
  late: number
  leave: number
}

/** GET /monthly-reports/{id} */
export interface ReportDetail {
  id: string
  status: ReportStatus
  revision: number
  student: { id: string; student_number: string; name: string }
  section: Section
  exam_period: ExamPeriod
  subjects: ReportSubjectRow[]
  general_comment: string | null
  general_comment_by: string | null
  attendance: AttendanceCounts
  missing_subjects: string[]
  submitted_by: string | null
  submitted_at: string | null
  returned_by: string | null
  returned_at: string | null
  return_reason: string | null
  published_by: string | null
  published_at: string | null
  /** Set while a published report is reopened for correction. */
  correction_reason: string | null
  publications: {
    revision: number
    published_at: string
    published_by: string
    correction_reason: string | null
    /** The publisher also prepared it, which the school's rule allowed. Null: from before the rule. */
    own_report: boolean | null
    /** Guardians who confirmed receiving this version. */
    receipts: { name: string; received_at: string }[]
  }[]
  /** Current guardians who have not confirmed the latest version. */
  waiting_for_receipt: string[]
  /** What the signed-in user may do now. The server checks again on every action. */
  can: { edit: boolean; submit: boolean; return: boolean; reopen: boolean; publish: boolean; export: boolean }
  /** Why someone who may publish in this section cannot publish this report. */
  publish_blocked: 'own_report' | null
}
