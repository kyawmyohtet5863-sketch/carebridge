import { Link, useParams, useSearchParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherAssignment } from '../../types/assignments'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { AttendanceSheet } from './AttendanceSheet'
import { CoverAttendance } from './CoverAttendance'

/** /teacher/attendance/:sectionId, `?date=` to open another day, `?cover=1` for a class covered today */
export function TeacherAttendancePage() {
  const { t } = useI18n()
  const id = Number(useParams().sectionId)
  const covering = useSearchParams()[0].get('cover') === '1' && Number.isInteger(id)

  if (!covering) return <OwnClassAttendance id={id} />
  return (
    <section className="space-y-6 py-8">
      <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
        {t('teacher.back')}
      </Link>
      <CoverAttendance sectionId={id} />
    </section>
  )
}

function OwnClassAttendance({ id }: { id: number }) {
  const { t } = useI18n()
  const date = useSearchParams()[0].get('date')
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
      {Number.isInteger(id) ? <AttendanceSheet sectionId={id} initialDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null} /> : <ErrorBanner message={t('attendance.sectionNotFound')} />}
    </section>
  )
}
