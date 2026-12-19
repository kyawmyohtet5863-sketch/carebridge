export type UserRole = 'main_admin' | 'sub_admin' | 'teacher' | 'guardian'

/** A grantable capability (planning report v1.1, section 4). */
export type Capability =
  | 'settings.academic'
  | 'students.manage'
  | 'guardian_links.verify'
  | 'assignments.manage'
  | 'attendance.record'
  | 'attendance.correct'
  | 'assessments.edit'
  | 'reports.review'
  | 'reports.publish'
  | 'reports.export'
  | 'requests.manage'
  | 'support.manage'
  | 'audit.read'
  | 'settings.language'
  | 'branding.edit'
  | 'branding.publish'

export type Theme = 'light' | 'dark'

/** "school" = every section; otherwise the section ids it is granted for. */
export type AccessScope = 'school' | number[]

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  /** Signed in with a temporary password; the API opens nothing else until they choose their own. */
  must_change_password?: boolean
  /** The account's own display language; null follows the school default. */
  locale?: 'en' | 'my' | null
  /** The school's default display language. */
  school_locale?: 'en' | 'my'
  /** The account's own light or dark choice; null follows the device. */
  theme?: Theme | null
  /** Administrators only: what they may do and where. The API still checks every request. */
  access?: Partial<Record<Capability, AccessScope>>
}
