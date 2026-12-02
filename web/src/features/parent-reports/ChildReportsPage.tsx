import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import type { ChildReports } from '../../types/parent'

/** /parent/children/:studentId/reports: published reports, newest first. */
export function ChildReportsPage() {
  const { studentId } = useParams()
  const list = useResource<ChildReports>(`/my/children/${studentId}/reports`)

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/parent" className="text-sm text-teal-700 hover:underline">
          ← My children
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          Reports{list.data ? ` · ${list.data.student.name}` : ''}
        </h1>
      </div>

      {list.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : !list.data ? (
        <ErrorBanner message={list.status === 404 ? 'This child is not linked to your account.' : list.error} />
      ) : list.data.reports.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">
          No reports have been published yet. Reports appear here once the school approves them.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {list.data.reports.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-medium text-slate-900">{r.exam_period.name}</p>
                <p className="text-sm text-slate-500">
                  {r.exam_period.starts_on} to {r.exam_period.ends_on}
                  {r.revision > 1 && ` · Corrected (version ${r.revision})`}
                </p>
              </div>
              <Link
                to={`/parent/children/${studentId}/reports/${r.id}`}
                aria-label={`View ${r.exam_period.name} report`}
                className="text-sm font-medium text-teal-700 hover:underline"
              >
                View
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
