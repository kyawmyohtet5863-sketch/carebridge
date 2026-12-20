import { Link, useParams, useSearchParams } from 'react-router'
import { DownloadPdfButton } from '../../components/DownloadPdfButton'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import { GradeKey } from '../results/Grades'
import type { PublishedReport } from '../../types/parent'
import { ReceiptPanel } from './ReceiptPanel'

/**
 * /parent/children/:studentId/reports/:reportId?revision=1
 * The report exactly as the school published it. Printable: navigation and
 * buttons are hidden on paper.
 *
 * A corrected report says so, with the school's reason, and links to the
 * version it replaced (planning report v1.1, section 5). `?revision=` opens
 * an earlier version.
 *
 * Labels follow the reader's language. Marks, names and comments are shown
 * exactly as published (planning report v1.1, section 7).
 */
export function PublishedReportPage() {
  const { studentId, reportId } = useParams()
  const { t, formatDate } = useI18n()
  const [search] = useSearchParams()
  const revision = search.get('revision')
  const path = `/my/children/${studentId}/reports/${reportId}`
  const report = useResource<PublishedReport>(revision ? `${path}?revision=${encodeURIComponent(revision)}` : path)
  const data = report.data
  const pagePath = `/parent/children/${studentId}/reports/${reportId}`
  const askPath = `/parent/requests?child=${studentId}&topic=report&about=${encodeURIComponent(data?.exam_period.name ?? '')}`

  return (
    <section className="space-y-6 py-8 print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`/parent/children/${studentId}/reports`} className="text-sm text-primary-700 hover:underline">
          {t('report.allReports')}
        </Link>
        {data && (
          <div className="flex flex-wrap items-start gap-2">
            <Link
              to={askPath}
              className="px-3 py-1.5 text-sm font-medium text-primary-700 hover:underline"
            >
              {t('report.ask')}
            </Link>
            <DownloadPdfButton path={`${path}/pdf?revision=${data.revision}`} />
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              {t('report.print')}
            </button>
          </div>
        )}
      </div>

      {report.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={report.status === 404 ? t('report.notFound') : report.error} />
      ) : (
        <article className="space-y-6 rounded-lg border border-neutral-200 bg-white p-6 print:border-0 print:p-0">
          {data.archived && (
            <p role="note" className="text-sm text-neutral-600">
              {t('report.archivedNote')}
            </p>
          )}
          {data.revision < data.latest_revision && (
            <div role="note" className="rounded-md border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-900">
              <p className="font-medium">{t('report.earlierTitle')}</p>
              <p className="mt-1">{t('report.earlierText')}</p>
              <Link to={pagePath} className="mt-1 inline-block font-medium underline print:hidden">
                {t('report.seeCurrent')}
              </Link>
            </div>
          )}
          {data.correction && (
            <div role="note" className="rounded-md border border-accent-200 bg-accent-50 px-4 py-3 text-sm text-accent-900">
              <p className="font-medium">{t('report.correctionTitle')}</p>
              <p className="mt-1">{t('report.correctionText', { date: formatDate(data.correction.replaces_published_at) })}</p>
              {data.correction.reason && (
                <p className="mt-1">{t('report.correctionReason', { reason: data.correction.reason })}</p>
              )}
              <Link
                to={`${pagePath}?revision=${data.correction.replaces_revision}`}
                className="mt-1 inline-block font-medium underline print:hidden"
              >
                {t('report.seeEarlier')}
              </Link>
            </div>
          )}

          <header>
            <p className="text-sm text-neutral-500">{t('report.kicker', { period: data.exam_period.name })}</p>
            <h1 className="mt-1 text-2xl font-semibold text-neutral-900">{data.student.name}</h1>
            <p className="text-sm text-neutral-600">
              {data.section.class} {data.section.name} · {data.section.academic_year} ·{' '}
              {t('report.studentNumber', { number: data.student.student_number })}
            </p>
          </header>

          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('report.caption')}</caption>
            <thead className="border-b border-neutral-200 text-neutral-600">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t('report.subject')}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t('report.mark')}
                </th>
                {data.grade_bands.length > 0 && (
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t('report.grade')}
                  </th>
                )}
                <th scope="col" className="py-2 font-medium">
                  {t('report.teacherComment')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {data.subjects.map((s) => (
                <tr key={s.code} className="align-top">
                  <th scope="row" className="py-2 pr-4 font-medium text-neutral-900">
                    {s.name}
                  </th>
                  <td className="py-2 pr-4 whitespace-nowrap text-neutral-800">
                    {s.not_assessed ? (
                      <span className="text-neutral-600 italic">{t('report.notAssessed')}</span>
                    ) : s.mark === null ? (
                      '—'
                    ) : (
                      `${s.mark} / ${s.max_mark}`
                    )}
                  </td>
                  {data.grade_bands.length > 0 && <td className="py-2 pr-4 font-medium text-neutral-900">{s.grade ?? '—'}</td>}
                  <td className="py-2 text-neutral-800">{s.comment ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <GradeKey bands={data.grade_bands} />

          <div>
            <h2 className="text-sm font-semibold text-neutral-900">
              {t('report.attendance', {
                range: t('common.dateRange', { from: data.exam_period.starts_on, to: data.exam_period.ends_on }),
              })}
            </h2>
            <dl className="mt-2 flex flex-wrap gap-6 text-sm">
              {(['present', 'absent', 'late', 'leave'] as const).map((key) => (
                <div key={key}>
                  <dt className="text-neutral-500">{t(`attendance.status.${key}`)}</dt>
                  <dd className="text-lg font-semibold text-neutral-900">{data.attendance[key]}</dd>
                </div>
              ))}
            </dl>
          </div>

          {data.general_comment && (
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">{t('report.generalComment')}</h2>
              <p className="mt-1 text-neutral-800">{data.general_comment}</p>
            </div>
          )}

          <footer className="border-t border-neutral-200 pt-4 text-xs text-neutral-500">
            {t('report.publishedBy', { name: data.published_by, date: formatDate(data.published_at) })}
            {data.revision > 1 && ` · ${t('report.correctedVersion', { revision: data.revision })}`}
          </footer>
        </article>
      )}
      {data && <ReceiptPanel report={data} path={path} askPath={askPath} reload={report.reload} />}
    </section>
  )
}
