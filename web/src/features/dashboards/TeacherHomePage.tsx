import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherAssignment } from '../../types/assignments'
import { useAuth } from '../auth/AuthContext'
import { TodayList } from './TodayList'

const sectionName = (a: TeacherAssignment) => `${a.section.class.name} ${a.section.name}`

/** The teacher's home page: today's unfinished work, then the sections and subjects they teach. */
export function TeacherHomePage() {
  const { user } = useAuth()
  const { t } = useI18n()
  const assignments = useCollection<TeacherAssignment>('/my/assignments')

  return (
    <section className="space-y-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary-700">{t('role.teacher')}</p>
          <h1 className="mt-1 text-2xl font-semibold text-neutral-900">{t('teacher.title')}</h1>
          <p className="mt-2 text-neutral-600">{t('common.welcome', { name: user?.name ?? '' })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/teacher/timetable"
            className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
          >
            {t('myTimetable.title')}
          </Link>
          <Link
            to="/teacher/students"
            className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
          >
            {t('myStudents.title')}
          </Link>
          <Link
            to="/teacher/requests"
            className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
          >
            {t('nav.familyRequests')}
          </Link>
          <Link
            to="/teacher/portfolio"
            className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
          >
            {t('growth.title')}
          </Link>
        </div>
      </div>

      <TodayList />

      <h2 className="text-lg font-semibold text-neutral-900">{t('teacher.classes')}</h2>
      <ErrorBanner message={assignments.error} />

      {assignments.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : assignments.items.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">
          {t('teacher.none')}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assignments.items.map((a) => (
            <li key={a.id} className="rounded-lg border border-neutral-200 bg-white p-5">
              <p className="text-sm text-neutral-500">{a.section.academic_year.name}</p>
              <h2 className="mt-1 text-lg font-semibold text-neutral-900">
                {a.section.class.name} {a.section.name}
              </h2>
              <p className="text-primary-800">{a.subject.name}</p>
              {a.student_count !== null && (
                <p className="mt-3 text-sm text-neutral-600">
                  {a.student_count === 1
                    ? t('teacher.studentCount.one')
                    : t('teacher.studentCount.other', { count: a.student_count })}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/teacher/attendance/${a.section.id}`}
                  aria-label={t('teacher.takeAttendanceAria', { section: sectionName(a), subject: a.subject.name })}
                  className="rounded-md bg-primary-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-800"
                >
                  {t('teacher.takeAttendance')}
                </Link>
                <Link
                  to={`/teacher/results/${a.section.id}/${a.subject.id}`}
                  aria-label={t('teacher.enterMarksAria', { section: sectionName(a), subject: a.subject.name })}
                  className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                >
                  {t('teacher.enterMarks')}
                </Link>
                <Link
                  to={`/teacher/sections/${a.section.id}/reports`}
                  aria-label={t('teacher.reportsAria', { section: sectionName(a) })}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                >
                  {t('teacher.reports')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
