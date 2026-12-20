import { Link, useParams, useSearchParams } from 'react-router'
import { ErrorBanner, SelectField } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { ChildTimetable, FamilyLesson } from '../../types/parent'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { isoWeekday, weekdayKey } from '../calendar/weekday'

/** /parent/children/:studentId/timetable: the class's lessons this week, or next week (`?week=next`). */
export function ChildTimetablePage() {
  const { studentId } = useParams()
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const week = params.get('week') === 'next' ? 'next' : 'this'

  return (
    <section className="space-y-6 py-8">
      <Link to="/parent" className="text-sm text-primary-700 hover:underline">
        {t('parent.backToChildren')}
      </Link>
      {/* Loaded afresh for each week, so one week's lessons never show under the other. */}
      <Week key={week} studentId={studentId!} week={week} onWeek={(w) => setParams(w === 'next' ? { week: 'next' } : {}, { replace: true })} />
    </section>
  )
}

function Week({ studentId, week, onWeek }: { studentId: string; week: 'this' | 'next'; onWeek: (week: string) => void }) {
  const { t, formatDate } = useI18n()
  const timetable = useResource<ChildTimetable>(`/my/children/${studentId}/timetable${week === 'next' ? '?week=next' : ''}`)
  const data = timetable.data

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">
          {t('childTimetable.title')}
          {data ? ` · ${data.student.name}` : ''}
        </h1>
        {data?.section && <p className="mt-1 text-sm text-neutral-600">{sectionLabel(data.section)}</p>}
      </div>
      <div className="max-w-xs">
        <SelectField label={t('childTimetable.week')} value={week} onChange={(e) => onWeek(e.target.value)}>
          <option value="this">{t('childTimetable.thisWeek')}</option>
          <option value="next">{t('childTimetable.nextWeek')}</option>
        </SelectField>
      </div>
      {timetable.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={timetable.status === 404 ? t('parent.childNotLinked') : timetable.error} />
      ) : !data.section ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('childTimetable.noClass')}</p>
      ) : data.days.every((d) => d.lessons.length === 0 && !d.day_off) ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('childTimetable.empty')}</p>
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.days.map((day) => (
            <div
              key={day.date}
              className={`rounded-lg border bg-white p-4 ${day.date === data.today ? 'border-primary-600' : 'border-neutral-200'}`}
            >
              <h2 id={`day-${day.date}`} className="font-semibold text-neutral-900">
                {t(weekdayKey(isoWeekday(day.date)))}
                <span className="ml-2 text-sm font-normal text-neutral-600">
                  {formatDate(`${day.date}T00:00:00`, { day: 'numeric', month: 'short' })}
                  {day.date === data.today && ` · ${t('childTimetable.today')}`}
                </span>
              </h2>
              {day.day_off ? (
                <p className="mt-2 text-sm text-neutral-600">
                  {day.day_off.name ? t('childTimetable.closed', { name: day.day_off.name }) : t('childTimetable.noSchool')}
                </p>
              ) : day.lessons.length === 0 ? (
                <p className="mt-2 text-sm text-neutral-600">{t('childTimetable.noLessons')}</p>
              ) : (
                <ul aria-labelledby={`day-${day.date}`} className="mt-2 divide-y divide-neutral-100">
                  {day.lessons.map((lesson) => (
                    <Lesson key={lesson.period.id} lesson={lesson} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function Lesson({ lesson }: { lesson: FamilyLesson }) {
  const { t } = useI18n()
  const { period } = lesson
  return (
    <li className="py-2 text-sm">
      <p className="text-neutral-600">
        {period.name}, {period.starts_at}–{period.ends_at}
      </p>
      <p className={`font-medium ${lesson.cancelled ? 'text-neutral-600 line-through' : 'text-neutral-900'}`}>{lesson.subject.name}</p>
      {lesson.cancelled ? (
        <p className="font-medium text-warning-800">{t('childTimetable.cancelled')}</p>
      ) : lesson.cover_teacher ? (
        <p className="font-medium text-primary-800">{t('childTimetable.coverTeacher', { name: lesson.cover_teacher })}</p>
      ) : (
        <p className="text-neutral-700">{lesson.teacher ?? t('childTimetable.teacherToCome')}</p>
      )}
    </li>
  )
}
