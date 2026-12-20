import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ErrorBanner, SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Section } from '../../types/academic'
import { useAccess } from '../auth/useAccess'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { ExamPeriodPanel } from './ExamPeriodPanel'
import { ReportListTable } from './ReportListTable'

/**
 * /admin/reports: review submitted reports, then publish or return them.
 * `?section=&period=` opens one class and period, e.g. from the overview.
 */
export function AdminReportsPage() {
  const { t } = useI18n()
  const sections = useCollection<Section>('/sections')
  const [search] = useSearchParams()
  const [sectionId, setSectionId] = useState(search.get('section') ?? '')
  const allowed = useAccess().sectionsFor(sections.items, 'reports.review', 'reports.publish', 'assessments.edit')
  const section = allowed.find((s) => String(s.id) === sectionId)

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.reports')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('adminReports.intro')}</p>
      </div>

      <ErrorBanner message={sections.error} />
      <div className="max-w-sm">
        <SelectField label={t('common.section')} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">{t('common.select')}</option>
          {allowed.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
        </SelectField>
      </div>

      {section && (
        <ExamPeriodPanel
          key={section.id}
          academicYearId={section.academic_year.id}
          initialPeriodId={String(section.id) === search.get('section') ? Number(search.get('period')) || undefined : undefined}
        >
          {(period) => <ReportListTable sectionId={section.id} periodId={period.id} reportPath="/admin/reports" />}
        </ExamPeriodPanel>
      )}
    </section>
  )
}
