import type { I18nValue } from '../../i18n/I18nContext'
import type { AccessGrant } from '../../types/access'
import { sectionLabel } from '../academic-structure/sectionLabel'

/** "Grade 7 A (2026-2027)" or "Whole school" (in the reader's language). */
export function scopeLabel(grant: Pick<AccessGrant, 'section'>, t: I18nValue['t']): string {
  return grant.section ? sectionLabel(grant.section) : t('common.wholeSchool')
}
