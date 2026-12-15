import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import type { ReportDetail } from '../../types/results'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { ReportStatusBadge } from './ReportStatusBadge'

interface ReportDetailPageProps {
  /** e.g. "/admin/reports" or "/teacher". */
  backTo: string
  backLabel: string
}

const formatTime = (iso: string) => new Date(iso).toLocaleString()

/**
 * One student's monthly report. Teachers add the general comment and submit;
 * administrators publish or return. The buttons follow the server's `can`
 * flags, and the server checks every action again.
 */
export function ReportDetailPage({ backTo, backLabel }: ReportDetailPageProps) {
  const { reportId } = useParams()
  const report = useResource<ReportDetail>(`/monthly-reports/${reportId}`)

  return (
    <section className="space-y-6 py-8">
      <Link to={backTo} className="text-sm text-teal-700 hover:underline">
        ← {backLabel}
      </Link>
      {report.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : !report.data ? (
        <ErrorBanner message={report.status === 404 ? 'Report not found.' : report.error} />
      ) : (
        // Re-created after each action so text boxes start from the saved values.
        <ReportView key={`${report.data.status}-${report.data.revision}`} report={report.data} reload={report.reload} />
      )}
    </section>
  )
}

function ReportView({ report, reload }: { report: ReportDetail; reload: () => Promise<void> }) {
  const action = useApiAction()
  const [comment, setComment] = useState(report.general_comment ?? '')
  const [commentSaved, setCommentSaved] = useState(false)
  const [reason, setReason] = useState('')
  const base = `/monthly-reports/${report.id}`

  async function saveComment(event: FormEvent) {
    event.preventDefault()
    if (await action.run('PUT', `${base}/comment`, { body: comment.trim() || null })) {
      setCommentSaved(true)
      await reload()
    }
  }

  async function submit() {
    if (!window.confirm('Submit this report for approval? Marks and comments are locked until it is returned.')) return
    if (await action.run('POST', `${base}/submit`)) await reload()
  }

  async function publish() {
    if (!window.confirm(`Publish ${report.student.name}'s report? Parents and guardians will be able to see it.`)) return
    if (await action.run('POST', `${base}/publish`)) await reload()
  }

  async function sendBack(event: FormEvent) {
    event.preventDefault()
    if (await action.run('POST', `${base}/return`, { reason })) await reload()
  }

  const workflowError = action.fieldErrors.report?.[0] ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            {sectionLabel(report.section)} · {report.exam_period.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">{report.student.name}</h1>
          <p className="font-mono text-xs text-slate-500">{report.student.student_number}</p>
        </div>
        <ReportStatusBadge status={report.status} />
      </div>

      {report.status === 'returned' && report.return_reason && (
        <div role="note" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-medium">Returned for correction{report.returned_by ? ` by ${report.returned_by}` : ''}</p>
          <p className="mt-1">{report.return_reason}</p>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Marks and comments</caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                Subject
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                Mark
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                Comment
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.subjects.map((row) => (
              <tr key={row.subject.id} className="align-top">
                <th scope="row" className="px-4 py-2 font-medium text-slate-900">
                  {row.subject.name}
                </th>
                <td className="px-4 py-2 text-slate-800">
                  {row.mark === null ? (
                    <span className="text-amber-800">Not entered</span>
                  ) : (
                    `${row.mark} / ${row.max_mark}`
                  )}
                </td>
                <td className="px-4 py-2 text-slate-800">
                  {row.comment ?? <span className="text-slate-400">—</span>}
                  {row.comment_by && <span className="block text-xs text-slate-500">{row.comment_by}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-slate-900">
          Attendance ({report.exam_period.starts_on} to {report.exam_period.ends_on})
        </h2>
        <dl className="mt-2 flex flex-wrap gap-6 text-sm">
          {(['present', 'absent', 'late', 'leave'] as const).map((key) => (
            <div key={key}>
              <dt className="capitalize text-slate-500">{key}</dt>
              <dd className="text-lg font-semibold text-slate-900">{report.attendance[key]}</dd>
            </div>
          ))}
        </dl>
      </div>

      {report.can.edit ? (
        <form onSubmit={saveComment} className="space-y-2">
          <label htmlFor="general-comment" className="text-sm font-semibold text-slate-900">
            General comment
          </label>
          <textarea
            id="general-comment"
            value={comment}
            maxLength={2000}
            rows={3}
            onChange={(e) => {
              setCommentSaved(false)
              setComment(e.target.value)
            }}
            className="block w-full rounded-md border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
          />
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={action.submitting || comment.trim() === (report.general_comment ?? '')}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              Save comment
            </button>
            {commentSaved && (
              <span role="status" className="text-sm text-teal-800">
                Comment saved.
              </span>
            )}
          </div>
        </form>
      ) : (
        report.general_comment && (
          <div>
            <h2 className="text-sm font-semibold text-slate-900">General comment</h2>
            <p className="mt-1 text-slate-800">{report.general_comment}</p>
            {report.general_comment_by && <p className="text-xs text-slate-500">{report.general_comment_by}</p>}
          </div>
        )
      )}

      <ErrorBanner message={action.error ?? workflowError ?? action.fieldErrors.body?.[0] ?? null} />

      {report.can.edit && report.missing_subjects.length > 0 && (
        <p className="text-sm text-amber-900">
          Before this report can be submitted, marks are needed for: {report.missing_subjects.join(', ')}.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {report.can.submit && (
          <PrimaryButton type="button" onClick={submit} disabled={action.submitting}>
            Submit for approval
          </PrimaryButton>
        )}
        {report.can.publish && (
          <PrimaryButton type="button" onClick={publish} disabled={action.submitting}>
            Publish
          </PrimaryButton>
        )}
      </div>

      {report.can.return && (
        <form onSubmit={sendBack} className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
          <label htmlFor="return-reason" className="text-sm font-semibold text-slate-900">
            Return to teachers
          </label>
          <textarea
            id="return-reason"
            value={reason}
            maxLength={1000}
            rows={2}
            placeholder="What needs to be corrected?"
            aria-invalid={action.fieldErrors.reason ? true : undefined}
            aria-describedby={action.fieldErrors.reason ? 'return-reason-error' : undefined}
            onChange={(e) => setReason(e.target.value)}
            className="block w-full rounded-md border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none aria-invalid:border-red-600"
          />
          {action.fieldErrors.reason && (
            <p id="return-reason-error" className="text-sm text-red-700">
              {action.fieldErrors.reason[0]}
            </p>
          )}
          <button
            type="submit"
            disabled={action.submitting}
            className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-800 hover:bg-red-50 disabled:opacity-60"
          >
            Return for correction
          </button>
        </form>
      )}

      <div className="text-sm text-slate-600">
        <h2 className="font-semibold text-slate-900">History</h2>
        <ul className="mt-1 space-y-1">
          {report.submitted_at && (
            <li>
              Submitted by {report.submitted_by} on {formatTime(report.submitted_at)}
            </li>
          )}
          {report.returned_at && (
            <li>
              Returned by {report.returned_by} on {formatTime(report.returned_at)}
            </li>
          )}
          {report.publications.map((p) => (
            <li key={p.revision}>
              Revision {p.revision} published by {p.published_by} on {formatTime(p.published_at)}
            </li>
          ))}
          {!report.submitted_at && report.publications.length === 0 && <li>Not submitted yet.</li>}
        </ul>
      </div>
    </div>
  )
}
