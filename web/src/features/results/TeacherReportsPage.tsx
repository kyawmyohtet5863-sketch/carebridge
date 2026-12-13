import { Link, useParams, useSearchParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherAssignment } from '../../types/assignments'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { ExamPeriodPanel } from './ExamPeriodPanel'
import { ReportListTable } from './ReportListTable'

/** /teacher/sections/:sectionId/reports, `?period=` to open one exam period */
export function TeacherReportsPage() {
  const { t } = useI18n()
  const sectionId = Number(useParams().sectionId)
  const assignments = useCollection<TeacherAssignment>('/my/assignments?years=all')
  const periodId = Number(useSearchParams()[0].get('period')) || undefined
  const section = assignments.items.find((a) => a.section.id === sectionId)?.section

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
          {t('teacher.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('nav.reports')}
          {section ? ` · ${sectionLabel(section)}` : ''}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">{t('teacherReports.intro')}</p>
      </div>

      {assignments.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : assignments.error ? (
        <ErrorBanner message={assignments.error} />
      ) : !section ? (
        <ErrorBanner message={t('teacher.notAssignedSection')} />
      ) : (
        <ExamPeriodPanel academicYearId={section.academic_year.id} initialPeriodId={periodId}>
          {(period) => <ReportListTable sectionId={sectionId} periodId={period.id} reportPath="/teacher/reports" />}
        </ExamPeriodPanel>
      )}
    </section>
  )
}
