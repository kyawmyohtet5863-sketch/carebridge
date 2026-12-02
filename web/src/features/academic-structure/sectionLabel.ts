import type { Section } from '../../types/academic'

/** e.g. "Grade 7 A (2026-2027)" */
export function sectionLabel(section: Section): string {
  return `${section.class.name} ${section.name} (${section.academic_year.name})`
}
