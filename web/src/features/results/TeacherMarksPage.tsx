import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useResource } from '../../hooks/useResource'
import type { TeacherAssignment } from '../../types/assignments'
import type { MarkSheet } from '../../types/results'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { ExamPeriodPanel } from './ExamPeriodPanel'
import { MarkSheetForm } from './MarkSheetForm'

/** /teacher/results/:sectionId/:subjectId */
export function TeacherMarksPage() {
  const params = useParams()
  const sectionId = Number(params.sectionId)
  const subjectId = Number(params.subjectId)
  const assignments = useCollection<TeacherAssignment>('/my/assignments')
  const assignment = assignments.items.find((a) => a.section.id === sectionId && a.subject.id === subjectId)

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-teal-700 hover:underline">
          ← My classes
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          Marks{assignment ? ` · ${assignment.subject.name} · ${sectionLabel(assignment.section)}` : ''}
        </h1>
      </div>

      {assignments.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : assignments.error ? (
        <ErrorBanner message={assignments.error} />
      ) : !assignment ? (
        <ErrorBanner message="You are not assigned to teach this subject in this section." />
      ) : (
        <ExamPeriodPanel academicYearId={assignment.section.academic_year.id}>
          {(period) => <MarkSheetLoader sectionId={sectionId} subjectId={subjectId} periodId={period.id} />}
        </ExamPeriodPanel>
      )}
    </section>
  )
}

function MarkSheetLoader({ sectionId, subjectId, periodId }: { sectionId: number; subjectId: number; periodId: number }) {
  const sheet = useResource<MarkSheet>(
    `/results?section_id=${sectionId}&subject_id=${subjectId}&exam_period_id=${periodId}`,
  )

  if (sheet.loading) {
    return (
      <p role="status" className="text-slate-600">
        Loading…
      </p>
    )
  }
  if (!sheet.data) return <ErrorBanner message={sheet.error} />
  return <MarkSheetForm sheet={sheet.data} onSaved={sheet.reload} />
}
