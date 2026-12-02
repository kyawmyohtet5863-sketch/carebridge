import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { attendanceStatuses } from '../../types/attendance'
import type { ChildAttendance } from '../../types/parent'

const statusLabel = Object.fromEntries(attendanceStatuses.map((s) => [s.value, s.label]))

const statusStyle: Record<string, string> = {
  present: 'text-teal-800',
  absent: 'font-medium text-red-800',
  late: 'text-amber-800',
  leave: 'text-slate-600',
}

/** /parent/children/:studentId/attendance: one month at a time, opening on the current month. */
export function ChildAttendancePage() {
  const { studentId } = useParams()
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
        <Link to="/parent" className="text-sm text-teal-700 hover:underline">
          ← My children
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          Attendance{data ? ` · ${data.student.name}` : ''}
        </h1>
      </div>

      <div>
        <label htmlFor="attendance-month" className="text-sm font-medium text-slate-700">
          Month
        </label>
        <input
          id="attendance-month"
          type="month"
          value={month ?? data?.month ?? ''}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-2 focus:border-teal-600 focus:outline-none"
        />
      </div>

      {attendance.error ? (
        <ErrorBanner message={attendance.status === 404 ? 'This child is not linked to your account.' : attendance.error} />
      ) : !showing ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : (
        <>
          <dl className="flex flex-wrap gap-6 rounded-lg border border-slate-200 bg-white p-4 text-sm">
            {(['present', 'absent', 'late', 'leave'] as const).map((key) => (
              <div key={key}>
                <dt className="text-slate-500">{statusLabel[key]}</dt>
                <dd className="text-lg font-semibold text-slate-900">{showing.totals[key]}</dd>
              </div>
            ))}
          </dl>

          {showing.days.length === 0 ? (
            <p className="text-slate-600">No attendance has been recorded for this month.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {showing.days.map((day) => (
                <li key={day.date} className="flex justify-between px-4 py-2 text-sm">
                  <span className="text-slate-700">
                    {new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                  <span className={statusStyle[day.status]}>{statusLabel[day.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
