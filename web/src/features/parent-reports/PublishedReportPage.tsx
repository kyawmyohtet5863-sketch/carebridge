import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import type { PublishedReport } from '../../types/parent'

/**
 * /parent/children/:studentId/reports/:reportId
 * The report exactly as the school published it. Printable: navigation and
 * buttons are hidden on paper.
 */
export function PublishedReportPage() {
  const { studentId, reportId } = useParams()
  const report = useResource<PublishedReport>(`/my/children/${studentId}/reports/${reportId}`)
  const data = report.data

  return (
    <section className="space-y-6 py-8 print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`/parent/children/${studentId}/reports`} className="text-sm text-teal-700 hover:underline">
          ← All reports
        </Link>
        {data && (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Print
          </button>
        )}
      </div>

      {report.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : !data ? (
        <ErrorBanner message={report.status === 404 ? 'Report not found.' : report.error} />
      ) : (
        <article className="space-y-6 rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0">
          <header>
            <p className="text-sm text-slate-500">Monthly report · {data.exam_period.name}</p>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">{data.student.name}</h1>
            <p className="text-sm text-slate-600">
              {data.section.class} {data.section.name} · {data.section.academic_year} · Student number{' '}
              {data.student.student_number}
            </p>
          </header>

          <table className="w-full text-left text-sm">
            <caption className="sr-only">Marks and teacher comments</caption>
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Subject
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Mark
                </th>
                <th scope="col" className="py-2 font-medium">
                  Teacher's comment
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.subjects.map((s) => (
                <tr key={s.code} className="align-top">
                  <th scope="row" className="py-2 pr-4 font-medium text-slate-900">
                    {s.name}
                  </th>
                  <td className="py-2 pr-4 text-slate-800">{s.mark === null ? '—' : `${s.mark} / ${s.max_mark}`}</td>
                  <td className="py-2 text-slate-800">{s.comment ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Attendance ({data.exam_period.starts_on} to {data.exam_period.ends_on})
            </h2>
            <dl className="mt-2 flex flex-wrap gap-6 text-sm">
              {(['present', 'absent', 'late', 'leave'] as const).map((key) => (
                <div key={key}>
                  <dt className="capitalize text-slate-500">{key}</dt>
                  <dd className="text-lg font-semibold text-slate-900">{data.attendance[key]}</dd>
                </div>
              ))}
            </dl>
          </div>

          {data.general_comment && (
            <div>
              <h2 className="text-sm font-semibold text-slate-900">General comment</h2>
              <p className="mt-1 text-slate-800">{data.general_comment}</p>
            </div>
          )}

          <footer className="border-t border-slate-200 pt-4 text-xs text-slate-500">
            Published by {data.published_by} on {new Date(data.published_at).toLocaleDateString()}
            {data.revision > 1 && ` · Version ${data.revision} (corrected)`}
          </footer>
        </article>
      )}
    </section>
  )
}
