import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { TeacherToday } from '../../types/today'
import { sectionLabel } from '../academic-structure/sectionLabel'

interface Task {
  key: string
  text: ReactNode
  to: string
  action: string
}

/**
 * Today (planning report v1.1, section 3): the teacher's unfinished work in
 * their own classes, most urgent kind first. Counts of work only, never a
 * comparison between children. Days off are never missing attendance.
 */
export function TodayList() {
  const { t, formatDate } = useI18n()
  const today = useResource<TeacherToday>('/my/today')
  const data = today.data
  const day = (date: string) => formatDate(`${date}T00:00:00`, { weekday: 'long', day: 'numeric', month: 'long' })

  const tasks: Task[] = []
  // At a fixed time today, so before everything else.
  for (const row of data?.covers ?? []) {
    tasks.push({
      key: `cover-${row.period.id}`,
      text: t('today.cover', {
        period: `${row.period.name} (${row.period.starts_at}–${row.period.ends_at})`,
        subject: row.subject.name,
        section: `${row.section.class.name} ${row.section.name}`,
        name: row.for_teacher,
      }),
      to: `/teacher/attendance/${row.section.id}?cover=1`,
      action: t('teacher.takeAttendance'),
    })
  }
  for (const row of data?.attendance ?? []) {
    const section = sectionLabel(row.section)
    const first = row.days[0]
    tasks.push({
      key: `attendance-${row.section.id}`,
      text:
        row.days.length === 1
          ? first.date === data!.date
            ? first.missing === 1
              ? t('today.attendanceToday.one', { section })
              : t('today.attendanceToday.other', { section, count: first.missing })
            : first.missing === 1
              ? t('today.attendanceDay.one', { section, date: day(first.date) })
              : t('today.attendanceDay.other', { section, date: day(first.date), count: first.missing })
          : t('today.attendanceDays', { section, count: row.days.length, date: day(first.date) }),
      to: `/teacher/attendance/${row.section.id}?date=${first.date}`,
      action: t('teacher.takeAttendance'),
    })
  }
  if (data && data.family_requests > 0) {
    tasks.push({
      key: 'family-requests',
      text:
        data.family_requests === 1
          ? t('today.familyRequests.one')
          : t('today.familyRequests.other', { count: data.family_requests }),
      to: '/teacher/requests',
      action: t('today.openRequests'),
    })
  }
  for (const row of data?.reports.filter((r) => r.kind === 'returned') ?? []) {
    const vars = { count: row.count, section: sectionLabel(row.section), period: row.exam_period.name }
    tasks.push({
      key: `returned-${row.section.id}-${row.exam_period.id}`,
      text: row.count === 1 ? t('today.returned.one', vars) : t('today.returned.other', vars),
      to: `/teacher/sections/${row.section.id}/reports?period=${row.exam_period.id}`,
      action: t('teacher.reports'),
    })
  }
  for (const row of data?.marks ?? []) {
    const vars = { count: row.missing, subject: row.subject.name, section: sectionLabel(row.section), period: row.exam_period.name }
    tasks.push({
      key: `marks-${row.section.id}-${row.subject.id}`,
      text: row.missing === 1 ? t('today.marks.one', vars) : t('today.marks.other', vars),
      to: `/teacher/results/${row.section.id}/${row.subject.id}?period=${row.exam_period.id}`,
      action: t('teacher.enterMarks'),
    })
  }
  for (const row of data?.reports.filter((r) => r.kind === 'ready') ?? []) {
    const vars = { count: row.count, section: sectionLabel(row.section), period: row.exam_period.name }
    tasks.push({
      key: `ready-${row.section.id}-${row.exam_period.id}`,
      text: row.count === 1 ? t('today.ready.one', vars) : t('today.ready.other', vars),
      to: `/teacher/sections/${row.section.id}/reports?period=${row.exam_period.id}`,
      action: t('teacher.reports'),
    })
  }

  return (
    <div className="space-y-3">
      <h2 id="today-heading" className="text-lg font-semibold text-neutral-900">
        {t('today.title')}
      </h2>
      <ErrorBanner message={today.error} />
      {today.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        data && (
          <>
            {data.day_off && (
              <p className="rounded-md border border-accent-200 bg-accent-50 px-3 py-2 text-sm text-accent-900">
                {data.day_off.name ? t('today.closed', { name: data.day_off.name }) : t('today.weeklyDayOff')}
              </p>
            )}
            {tasks.length === 0 ? (
              <p className="rounded-lg border border-neutral-200 bg-white p-4 text-neutral-600">{t('today.nothing')}</p>
            ) : (
              <ul aria-labelledby="today-heading" className="space-y-3">
                {tasks.map((task) => (
                  <li
                    key={task.key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4"
                  >
                    <p className="text-neutral-900">{task.text}</p>
                    <Link
                      to={task.to}
                      className="rounded-md bg-primary-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-800"
                    >
                      {task.action}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
    </div>
  )
}
