import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { DownloadPdfButton } from '../../components/DownloadPdfButton'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import type { MessageKey } from '../../i18n/en'
import { useI18n } from '../../i18n/I18nContext'
import type { ReportDetail } from '../../types/results'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAccess } from '../auth/useAccess'
import { GradeKey } from './Grades'
import { ReportStatusBadge } from './ReportStatusBadge'

interface ReportDetailPageProps {
  /** e.g. "/admin/reports" or "/teacher". */
  backTo: string
  /** The page `backTo` opens, e.g. 'nav.reports'. */
  backLabel: MessageKey
}

/**
 * One student's monthly report. Teachers add the general comment and submit;
 * administrators publish or return, and reopen a published report for
 * correction. The buttons follow the server's `can` flags, and the server
 * checks every action again.
 */
export function ReportDetailPage({ backTo, backLabel }: ReportDetailPageProps) {
  const { t } = useI18n()
  const { reportId } = useParams()
  const report = useResource<ReportDetail>(`/monthly-reports/${reportId}`)

  return (
    <section className="space-y-6 py-8">
      <Link to={backTo} className="text-sm text-primary-700 hover:underline">
        ← {t(backLabel)}
      </Link>
      {report.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !report.data ? (
        <ErrorBanner message={report.status === 404 ? t('report.notFound') : report.error} />
      ) : (
        // Re-created after each action so text boxes start from the saved values.
        <ReportView key={`${report.data.status}-${report.data.revision}`} report={report.data} reload={report.reload} />
      )}
    </section>
  )
}

function ReportView({ report, reload }: { report: ReportDetail; reload: () => Promise<void> }) {
  const { t, formatDateTime } = useI18n()
  const access = useAccess()
  const action = useApiAction()
  const [comment, setComment] = useState(report.general_comment ?? '')
  const [commentSaved, setCommentSaved] = useState(false)
  const [reason, setReason] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const base = `/monthly-reports/${report.id}`

  async function saveComment(event: FormEvent) {
    event.preventDefault()
    if (await action.run('PUT', `${base}/comment`, { body: comment.trim() || null })) {
      setCommentSaved(true)
      await reload()
    }
  }

  async function submit() {
    if (!window.confirm(t('review.submitConfirm'))) return
    if (await action.run('POST', `${base}/submit`)) await reload()
  }

  async function publish() {
    if (!window.confirm(t('review.publishConfirm', { name: report.student.name }))) return
    if (await action.run('POST', `${base}/publish`)) await reload()
  }

  async function sendBack(event: FormEvent) {
    event.preventDefault()
    if (await action.run('POST', `${base}/return`, { reason })) await reload()
  }

  async function reopen(event: FormEvent) {
    event.preventDefault()
    if (await action.run('POST', `${base}/reopen`, { reason: reopenReason })) await reload()
  }

  const graded = report.exam_period.grade_bands.length > 0
  const workflowError = action.fieldErrors.report?.[0] ?? null
  // While a published report is corrected, its return reason is the correction reason: show it once.
  const correcting = report.correction_reason !== null
  const showReturnNote =
    report.status === 'returned' && report.return_reason && report.return_reason !== report.correction_reason

  // Newest first. Only the latest submission and return are kept, so they are placed by time among the versions.
  const historyItems = [
    ...report.publications.map((p, index) => ({
      at: p.published_at,
      row: (
        <li key={`published-${p.revision}`}>
          {t('review.publishedBy', { revision: p.revision, name: p.published_by, date: formatDateTime(p.published_at) })}
          {p.correction_reason && (
            <span className="block text-xs text-neutral-500">
              {t('review.correctionReason', { reason: p.correction_reason })}
            </span>
          )}
          {p.own_report && <span className="block text-xs text-neutral-500">{t('review.publishedOwn')}</span>}
          {p.receipts.map((r, i) => (
            <span key={i} className="block text-xs">
              {t('receipt.by', { name: r.name, date: formatDateTime(r.received_at) })}
            </span>
          ))}
          {index === 0 && report.waiting_for_receipt.length > 0 && (
            <span className="block text-xs">
              {t('receipt.waiting', { names: report.waiting_for_receipt.join(t('common.listSeparator')) })}
            </span>
          )}
        </li>
      ),
    })),
    ...(report.submitted_at
      ? [
          {
            at: report.submitted_at,
            row: (
              <li key="submitted">
                {t('review.submittedBy', { name: report.submitted_by ?? '', date: formatDateTime(report.submitted_at) })}
              </li>
            ),
          },
        ]
      : []),
    ...(report.returned_at
      ? [
          {
            at: report.returned_at,
            row: (
              <li key="returned">
                {t('review.returnedOn', { name: report.returned_by ?? '', date: formatDateTime(report.returned_at) })}
              </li>
            ),
          },
        ]
      : []),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-500">
            {sectionLabel(report.section)} · {report.exam_period.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-neutral-900">{report.student.name}</h1>
          <p className="font-mono text-xs text-neutral-500">{report.student.student_number}</p>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          {/* Only published versions are exported: the latest one, whatever is being edited now. */}
          {report.can.export && <DownloadPdfButton path={`${base}/pdf`} />}
          <ReportStatusBadge status={report.status} />
        </div>
      </div>

      {report.status === 'archived' && (
        <p role="note" className="rounded-md border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          {t('review.archivedNote')}
        </p>
      )}

      {correcting && (
        <div role="note" className="rounded-md border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-900">
          <p className="font-medium">{t('review.correcting', { revision: report.revision })}</p>
          <p className="mt-1">{report.correction_reason}</p>
          <p className="mt-1 text-xs">{t('review.correctingText', { revision: report.revision })}</p>
        </div>
      )}

      {showReturnNote && (
        <div role="note" className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-900">
          <p className="font-medium">
            {report.returned_by ? t('review.returnedBy', { name: report.returned_by }) : t('reportStatus.returned')}
          </p>
          <p className="mt-1">{report.return_reason}</p>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('review.caption')}</caption>
          <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('report.subject')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('report.mark')}
              </th>
              {graded && (
                <th scope="col" className="px-4 py-2 font-medium">
                  {t('report.grade')}
                </th>
              )}
              <th scope="col" className="px-4 py-2 font-medium">
                {t('common.comment')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {report.subjects.map((row) => (
              <tr key={row.subject.id} className="align-top">
                <th scope="row" className="px-4 py-2 font-medium text-neutral-900">
                  {row.subject.name}
                </th>
                <td className="px-4 py-2 whitespace-nowrap text-neutral-800">
                  {row.not_assessed ? (
                    <span className="text-neutral-600 italic">{t('report.notAssessed')}</span>
                  ) : row.mark === null ? (
                    <span className="text-warning-800">{t('review.notEntered')}</span>
                  ) : (
                    `${row.mark} / ${row.max_mark}`
                  )}
                </td>
                {graded && <td className="px-4 py-2 font-medium text-neutral-900">{row.grade ?? '—'}</td>}
                <td className="px-4 py-2 text-neutral-800">
                  {row.comment ?? <span className="text-neutral-500">—</span>}
                  {row.comment_by && <span className="block text-xs text-neutral-500">{row.comment_by}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <GradeKey bands={report.exam_period.grade_bands} />

      <div>
        <h2 className="text-sm font-semibold text-neutral-900">
          {t('report.attendance', {
            range: t('common.dateRange', { from: report.exam_period.starts_on, to: report.exam_period.ends_on }),
          })}
        </h2>
        <dl className="mt-2 flex flex-wrap gap-6 text-sm">
          {(['present', 'absent', 'late', 'leave'] as const).map((key) => (
            <div key={key}>
              <dt className="text-neutral-500">{t(`attendance.status.${key}`)}</dt>
              <dd className="text-lg font-semibold text-neutral-900">{report.attendance[key]}</dd>
            </div>
          ))}
        </dl>
      </div>

      {report.can.edit ? (
        <form onSubmit={saveComment} className="space-y-2">
          <label htmlFor="general-comment" className="text-sm font-semibold text-neutral-900">
            {t('report.generalComment')}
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
            className="block w-full rounded-md border border-neutral-300 px-3 py-2 focus:border-primary-600 focus:outline-none"
          />
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={action.submitting || comment.trim() === (report.general_comment ?? '')}
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
            >
              {t('review.saveComment')}
            </button>
            {commentSaved && (
              <span role="status" className="text-sm text-primary-800">
                {t('review.commentSaved')}
              </span>
            )}
          </div>
        </form>
      ) : (
        report.general_comment && (
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">{t('report.generalComment')}</h2>
            <p className="mt-1 text-neutral-800">{report.general_comment}</p>
            {report.general_comment_by && <p className="text-xs text-neutral-500">{report.general_comment_by}</p>}
          </div>
        )
      )}

      <ErrorBanner message={action.error ?? workflowError ?? action.fieldErrors.body?.[0] ?? null} />

      {report.can.edit && report.missing_subjects.length > 0 && (
        <p className="text-sm text-warning-900">
          {t('review.missing', { subjects: report.missing_subjects.join(t('common.listSeparator')) })}
        </p>
      )}

      {report.publish_blocked === 'own_report' && (
        <div role="note" className="rounded-md border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-900">
          <p className="font-medium">{t('review.ownReport')}</p>
          <p className="mt-1">{t('review.ownReportHelp')}</p>
          {access.isMainAdmin && (
            <Link to="/admin/settings/publishing" className="mt-1 inline-block font-medium underline">
              {t('review.ownReportRule')}
            </Link>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {report.can.submit && (
          <PrimaryButton type="button" onClick={submit} disabled={action.submitting}>
            {t('review.submit')}
          </PrimaryButton>
        )}
        {report.can.publish && (
          <PrimaryButton type="button" onClick={publish} disabled={action.submitting}>
            {t('review.publish')}
          </PrimaryButton>
        )}
      </div>

      {report.can.return && (
        <form onSubmit={sendBack} className="space-y-2 rounded-lg border border-neutral-200 bg-white p-4">
          <label htmlFor="return-reason" className="text-sm font-semibold text-neutral-900">
            {t('review.returnTitle')}
          </label>
          <textarea
            id="return-reason"
            value={reason}
            maxLength={1000}
            rows={2}
            placeholder={t('review.returnHint')}
            aria-invalid={action.fieldErrors.reason ? true : undefined}
            aria-describedby={action.fieldErrors.reason ? 'return-reason-error' : undefined}
            onChange={(e) => setReason(e.target.value)}
            className="block w-full rounded-md border border-neutral-300 px-3 py-2 focus:border-primary-600 focus:outline-none aria-invalid:border-danger-600"
          />
          {action.fieldErrors.reason && (
            <p id="return-reason-error" className="text-sm text-danger-700">
              {action.fieldErrors.reason[0]}
            </p>
          )}
          <button
            type="submit"
            disabled={action.submitting}
            className="rounded-md border border-danger-300 px-3 py-1.5 text-sm font-medium text-danger-800 hover:bg-danger-50 disabled:opacity-60"
          >
            {t('review.returnButton')}
          </button>
        </form>
      )}

      {report.can.reopen && (
        <form onSubmit={reopen} className="space-y-2 rounded-lg border border-neutral-200 bg-white p-4">
          <label htmlFor="reopen-reason" className="text-sm font-semibold text-neutral-900">
            {t('review.reopenTitle')}
          </label>
          <p className="text-sm text-neutral-600">{t('review.reopenHelp')}</p>
          {report.status === 'archived' && <p className="text-sm text-neutral-600">{t('review.reopenArchivedHelp')}</p>}
          <textarea
            id="reopen-reason"
            value={reopenReason}
            maxLength={1000}
            rows={2}
            placeholder={t('review.reopenHint')}
            aria-invalid={action.fieldErrors.reason ? true : undefined}
            aria-describedby={action.fieldErrors.reason ? 'reopen-reason-error' : undefined}
            onChange={(e) => setReopenReason(e.target.value)}
            className="block w-full rounded-md border border-neutral-300 px-3 py-2 focus:border-primary-600 focus:outline-none aria-invalid:border-danger-600"
          />
          {action.fieldErrors.reason && (
            <p id="reopen-reason-error" className="text-sm text-danger-700">
              {action.fieldErrors.reason[0]}
            </p>
          )}
          <button
            type="submit"
            disabled={action.submitting}
            className="rounded-md border border-warning-300 px-3 py-1.5 text-sm font-medium text-warning-900 hover:bg-warning-50 disabled:opacity-60"
          >
            {t('review.reopenButton')}
          </button>
        </form>
      )}

      <div className="text-sm text-neutral-600">
        <h2 className="font-semibold text-neutral-900">{t('review.history')}</h2>
        <ul className="mt-1 space-y-1">
          {historyItems.map((item) => item.row)}
          {!report.submitted_at && report.publications.length === 0 && <li>{t('review.notSubmitted')}</li>}
        </ul>
      </div>
    </div>
  )
}
