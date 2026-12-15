import type { AccessGrant } from '../../types/access'
import { sectionLabel } from '../academic-structure/sectionLabel'

/** "Grade 7 A (2026-2027)" or "Whole school" */
export function scopeLabel(grant: Pick<AccessGrant, 'section'>): string {
  return grant.section ? sectionLabel(grant.section) : 'Whole school'
}

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString()
