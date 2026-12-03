import type { Section } from './academic'

export type LinkRequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn'

/** How the school confirmed a relationship. Placeholders until the school confirms its practice. */
export type VerificationMethod = 'in_person' | 'enrollment_records' | 'signed_form'

export const verificationMethods: { value: VerificationMethod; label: string }[] = [
  { value: 'in_person', label: 'Identity checked in person' },
  { value: 'enrollment_records', label: 'Named on the enrollment records' },
  { value: 'signed_form', label: 'Signed form from an existing guardian' },
]

/** GET /my/link-requests: what a guardian sees of their own requests. */
export interface MyLinkRequest {
  id: string
  status: LinkRequestStatus
  student_number: string
  student_name: string
  date_of_birth: string | null
  relationship: string
  note: string | null
  submitted_at: string
  decided_at: string | null
  message: string
}

export interface LinkStudent {
  id: string
  student_number: string
  name: string
  date_of_birth: string | null
  section: Section | null
}

/** GET /link-requests: what verifiers see. */
export interface LinkRequest {
  id: string
  status: LinkRequestStatus
  submitted_at: string
  guardian: { id: string; name: string; email: string; phone: string | null; is_active: boolean }
  claim: {
    student_number: string
    student_name: string
    date_of_birth: string | null
    relationship: string
    note: string | null
  }
  /** The student whose number matched, or null. */
  student: LinkStudent | null
  /** Hints only: a match is not proof. Null when there is nothing to compare. */
  checks: { name_matches: boolean | null; date_of_birth_matches: boolean | null }
  decision: {
    by: string | null
    at: string | null
    verification_method: string | null
    verification_method_label: string | null
    evidence_note: string | null
    reason: string | null
  } | null
}

/** GET /students/:id/guardian-links */
export interface GuardianLink {
  id: number
  state: 'active' | 'expired' | 'revoked'
  guardian: { id: string; name: string; email: string; phone: string | null }
  relationship: string | null
  verification_method: string | null
  verification_method_label: string | null
  verification_reason: string | null
  verified_by: string | null
  verified_at: string | null
  expires_at: string | null
  revoked_at: string | null
  revoked_by: string | null
  revoke_reason: string | null
}
