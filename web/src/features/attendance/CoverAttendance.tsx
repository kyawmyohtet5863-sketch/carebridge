import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherToday } from '../../types/today'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { AttendanceSheet } from './AttendanceSheet'

/** The register of a class the teacher covers today: today only, so without a date to choose. */
export function CoverAttendance({ sectionId }: { sectionId: number }) {
  const { t } = useI18n()
  const today = useResource<TeacherToday>('/my/today')
  const cover = today.data?.covers.find((c) => c.section.id === sectionId)

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">
          {t('nav.attendance')}
          {cover ? ` · ${sectionLabel(cover.section)}` : ''}
        </h1>
        {cover && <p className="mt-1 text-sm text-neutral-600">{t('covers.attendanceToday')}</p>}
      </div>
      <AttendanceSheet sectionId={sectionId} todayOnly />
    </>
  )
}
