import { Link, useParams, useSearchParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherAssignment } from '../../types/assignments'
import type { MarkSheet } from '../../types/results'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { ExamPeriodPanel } from './ExamPeriodPanel'
import { MarkSheetForm } from './MarkSheetForm'

/** /teacher/results/:sectionId/:subjectId, `?period=` to open one exam period */
export function TeacherMarksPage() {
  const { t } = useI18n()
  const params = useParams()
  const sectionId = Number(params.sectionId)
  const subjectId = Number(params.subjectId)
  const assignments = useCollection<TeacherAssignment>('/my/assignments?years=all')
  const periodId = Number(useSearchParams()[0].get('period')) || undefined
  const assignment = assignments.items.find((a) => a.section.id === sectionId && a.subject.id === subjectId)

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
          {t('teacher.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('marks.title')}
          {assignment ? ` · ${assignment.subject.name} · ${sectionLabel(assignment.section)}` : ''}
        </h1>
      </div>

      {assignments.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : assignments.error ? (
        <ErrorBanner message={assignments.error} />
      ) : !assignment ? (
        <ErrorBanner message={t('teacher.notAssignedSubject')} />
      ) : (
        <ExamPeriodPanel academicYearId={assignment.section.academic_year.id} initialPeriodId={periodId}>
          {(period) => <MarkSheetLoader sectionId={sectionId} subjectId={subjectId} periodId={period.id} />}
        </ExamPeriodPanel>
      )}
    </section>
  )
}

function MarkSheetLoader({ sectionId, subjectId, periodId }: { sectionId: number; subjectId: number; periodId: number }) {
  const { t } = useI18n()
  const sheet = useResource<MarkSheet>(
    `/results?section_id=${sectionId}&subject_id=${subjectId}&exam_period_id=${periodId}`,
  )

  if (sheet.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!sheet.data) return <ErrorBanner message={sheet.error} />
  return <MarkSheetForm sheet={sheet.data} onSaved={sheet.reload} />
}
