/** e.g. "Grade 7 A (2026-2027)" */
export function sectionLabel(section: { name: string; class: { name: string }; academic_year: { name: string } }): string {
  return `${section.class.name} ${section.name} (${section.academic_year.name})`
}
