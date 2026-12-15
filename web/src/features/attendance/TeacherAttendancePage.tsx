import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherAssignment } from '../../types/assignments'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { AttendanceSheet } from './AttendanceSheet'

/** /teacher/attendance/:sectionId */
export function TeacherAttendancePage() {
  const { t } = useI18n()
  const { sectionId } = useParams()
  const id = Number(sectionId)
  const assignments = useCollection<TeacherAssignment>('/my/assignments')
  const section = assignments.items.find((a) => a.section.id === id)?.section

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
          {t('teacher.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('nav.attendance')}
          {section ? ` · ${sectionLabel(section)}` : ''}
        </h1>
      </div>
      {Number.isInteger(id) ? <AttendanceSheet sectionId={id} /> : <ErrorBanner message={t('attendance.sectionNotFound')} />}
    </section>
  )
}
