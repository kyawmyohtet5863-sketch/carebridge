import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { MyTimetable } from '../../types/timetable'
import { dateRange } from '../calendar/dateRange'
import { dayLabel } from '../calendar/weekday'
import { TeacherWeek } from './TeacherWeek'

/** /teacher/timetable: the signed-in teacher's own week. */
export function MyTimetablePage() {
  const { t, formatDate } = useI18n()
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
      {week.data && week.data.absences.length > 0 && (
        <p className="rounded-md border border-accent-200 bg-accent-50 px-3 py-2 text-sm text-accent-900">
          {t('covers.youAreAway', { dates: week.data.absences.map((a) => dateRange(a, formatDate)).join(', ') })}
        </p>
      )}
      {week.data && week.data.covers.length > 0 && (
        <div className="space-y-2">
          <h2 id="covers-heading" className="text-lg font-semibold text-neutral-900">
            {t('covers.title')}
          </h2>
          <p className="text-sm text-neutral-600">{t('covers.intro')}</p>
          <ul aria-labelledby="covers-heading" className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {week.data.covers.map((c) => (
              <li key={`${c.date}-${c.period.id}`} className="p-4">
                <p className="font-medium text-neutral-900">
                  {dayLabel(c.date, t, formatDate)} · {c.period.name}, {c.period.starts_at}–{c.period.ends_at}
                </p>
                <p className="text-sm text-neutral-700">
                  {t('covers.lesson', { section: `${c.section.class.name} ${c.section.name}`, subject: c.subject.name, name: c.for_teacher })}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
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
