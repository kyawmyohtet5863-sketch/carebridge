import { useState } from 'react'
import { ErrorBanner, SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import type { Section } from '../../types/academic'
import { useAccess } from '../auth/useAccess'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { ExamPeriodPanel } from './ExamPeriodPanel'
import { ReportListTable } from './ReportListTable'

/** /admin/reports: review submitted reports, then publish or return them. */
export function AdminReportsPage() {
  const sections = useCollection<Section>('/sections')
  const [sectionId, setSectionId] = useState('')
  const allowed = useAccess().sectionsFor(sections.items, 'reports.review', 'reports.publish', 'assessments.edit')
  const section = allowed.find((s) => String(s.id) === sectionId)

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Monthly reports</h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose a section to see each student's report. Open a report awaiting approval to publish it or return it
          to the teachers.
        </p>
      </div>

      <ErrorBanner message={sections.error} />
      <div className="max-w-sm">
        <SelectField label="Section" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">Select…</option>
          {allowed.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
        </SelectField>
      </div>

      {section && (
        <ExamPeriodPanel key={section.id} academicYearId={section.academic_year.id}>
          {(period) => <ReportListTable sectionId={section.id} periodId={period.id} reportPath="/admin/reports" />}
        </ExamPeriodPanel>
      )}
    </section>
  )
}
