import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { MyTimetable } from '../../types/timetable'
import { TeacherWeek } from './TeacherWeek'

/** /teacher/timetable: the signed-in teacher's own week. */
export function MyTimetablePage() {
  const { t } = useI18n()
  const week = useResource<MyTimetable>('/my/timetable')

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
          {t('teacher.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('myTimetable.title')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('myTimetable.intro')}</p>
      </div>
      <ErrorBanner message={week.error} />
      {week.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        week.data &&
        (week.data.lessons.length === 0 ? (
          <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('myTimetable.empty')}</p>
        ) : (
          <TeacherWeek caption={t('myTimetable.title')} week={week.data} today={week.data.today} />
        ))
      )}
    </section>
  )
}
