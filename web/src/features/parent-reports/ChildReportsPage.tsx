import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { ChildReports } from '../../types/parent'
import { MarksByMonth } from './MarksByMonth'

/** /parent/children/:studentId/reports: published reports, newest first. */
export function ChildReportsPage() {
  const { studentId } = useParams()
  const { t, formatDate } = useI18n()
  const list = useResource<ChildReports>(`/my/children/${studentId}/reports`)

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/parent" className="text-sm text-primary-700 hover:underline">
          {t('parent.backToChildren')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('childReports.title')}
          {list.data ? ` · ${list.data.student.name}` : ''}
        </h1>
      </div>

      {list.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !list.data ? (
        <ErrorBanner message={list.status === 404 ? t('parent.childNotLinked') : list.error} />
      ) : list.data.reports.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('childReports.none')}</p>
      ) : (
        <>
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {list.data.reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  {/* Exam period names are written by the school and shown as written. */}
                  <p className="font-medium text-neutral-900">
                    {r.exam_period.name}
                    {!r.received_at && (
                      <span className="ml-2 rounded-full bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-900">
                        {t('receipt.new')}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-neutral-500">
                    {t('common.dateRange', { from: r.exam_period.starts_on, to: r.exam_period.ends_on })}
                    {r.revision > 1 && ` · ${t('childReports.corrected', { revision: r.revision })}`}
                    {r.archived && ` · ${t('childReports.archived')}`}
                    {r.received_at && ` · ${t('receipt.receivedOn', { date: formatDate(r.received_at) })}`}
                  </p>
                </div>
                <Link
                  to={`/parent/children/${studentId}/reports/${r.id}`}
                  aria-label={t('childReports.viewAria', { period: r.exam_period.name })}
                  className="text-sm font-medium text-primary-700 hover:underline"
                >
                  {t('childReports.view')}
                </Link>
              </li>
            ))}
          </ul>
          <MarksByMonth reports={list.data.reports} />
        </>
      )}
    </section>
  )
}
