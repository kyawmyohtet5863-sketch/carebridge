import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { ChildAttendance } from '../../types/parent'
import { dateRange } from '../calendar/dateRange'

const statusStyle: Record<string, string> = {
  present: 'text-primary-800',
  absent: 'font-medium text-danger-800',
  late: 'text-warning-800',
  leave: 'text-neutral-600',
}

/** /parent/children/:studentId/attendance: one month at a time, opening on the current month. */
export function ChildAttendancePage() {
  const { studentId } = useParams()
  const { t, formatDate } = useI18n()
  const [month, setMonth] = useState<string | null>(null)
  const attendance = useResource<ChildAttendance>(
    `/my/children/${studentId}/attendance${month ? `?month=${month}` : ''}`,
  )
  const data = attendance.data
  // The previous month stays in memory until the new one arrives; never show it under the new month.
  const showing = data && (month === null || data.month === month) ? data : null

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/parent" className="text-sm text-primary-700 hover:underline">
          {t('parent.backToChildren')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('childAttendance.title')}
          {data ? ` · ${data.student.name}` : ''}
        </h1>
      </div>

      <div>
        <label htmlFor="attendance-month" className="text-sm font-medium text-neutral-700">
          {t('childAttendance.month')}
        </label>
        <input
          id="attendance-month"
          type="month"
          value={month ?? data?.month ?? ''}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="mt-1 block rounded-md border border-neutral-300 bg-white px-3 py-2 focus:border-primary-600 focus:outline-none"
        />
      </div>

      {attendance.error ? (
        <ErrorBanner message={attendance.status === 404 ? t('parent.childNotLinked') : attendance.error} />
      ) : !showing ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        <>
          <dl className="flex flex-wrap gap-6 rounded-lg border border-neutral-200 bg-white p-4 text-sm">
            {(['present', 'absent', 'late', 'leave'] as const).map((key) => (
              <div key={key}>
                <dt className="text-neutral-500">{t(`attendance.status.${key}`)}</dt>
                <dd className="text-lg font-semibold text-neutral-900">{showing.totals[key]}</dd>
              </div>
            ))}
          </dl>

          {showing.closures.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-accent-200 bg-accent-50 px-4 py-3 text-sm text-accent-900">
              {showing.closures.map((closure) => (
                <li key={closure.starts_on}>
                  {t('childAttendance.closed', { name: closure.name, dates: dateRange(closure, formatDate) })}
                </li>
              ))}
            </ul>
          )}

          {showing.days.length === 0 ? (
            <p className="text-neutral-600">{t('childAttendance.none')}</p>
          ) : (
            <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {showing.days.map((day) => (
                <li key={day.date} className="flex justify-between px-4 py-2 text-sm">
                  <span className="text-neutral-700">
                    {formatDate(`${day.date}T00:00:00`, { weekday: 'short', day: 'numeric', month: 'short' })}
                  </span>
                  <span className={statusStyle[day.status]}>{t(`attendance.status.${day.status}`)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to={`/parent/requests?child=${studentId}&topic=attendance`}
            className="inline-block text-sm text-primary-700 hover:underline"
          >
            {t('childAttendance.reportError')}
          </Link>
        </>
      )}
    </section>
  )
}
