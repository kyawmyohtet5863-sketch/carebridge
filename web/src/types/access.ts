import type { Section } from './academic'
import type { Capability } from './user'

/** GET /access/capabilities */
export interface CapabilityInfo {
  value: Capability
  label: string
  description: string
  school_wide_only: boolean
}

export interface AccessGrant {
  id: number
  capability: Capability
  capability_label: string
  /** Null means the whole school. */
  section: Section | null
  reason: string
  expires_at: string | null
  granted_by: string | null
  granted_at: string
  revoked_at: string | null
  revoked_by: string | null
  revoke_reason: string | null
  active: boolean
}

/** GET /sub-admins: each Sub-admin with their current access. */
export interface SubAdmin {
  id: string
  name: string
  email: string
  is_active: boolean
  grants: AccessGrant[]
}

/** A Main Admin's account, as other Main Admins see it. */
export interface MainAdmin {
  id: string
  name: string
  email: string
  is_active: boolean
}
