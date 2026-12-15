import { useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, SelectField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { FamilyRequest } from '../../types/requests'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { RequestStatusBadge } from './RequestStatusBadge'

const filters = ['open', 'submitted', 'in_progress', 'resolved', 'withdrawn', 'all'] as const

/** /admin/family-requests: requests for students in the reader's sections, oldest waiting first. */
export function FamilyRequestsPage() {
  const { t, formatDate } = useI18n()
  const [status, setStatus] = useState<(typeof filters)[number]>('open')
  const [page, setPage] = useState(1)
  const requests = useCollection<FamilyRequest>(`/family-requests?status=${status}&page=${page}`)

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.familyRequests')}</h1>
        <p className="mt-1 max-w-2xl text-neutral-600">{t('familyRequests.intro')}</p>
      </div>
      <div className="max-w-xs">
        <SelectField
          label={t('familyRequests.show')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as (typeof filters)[number])
            setPage(1)
          }}
        >
          {filters.map((value) => (
            <option key={value} value={value}>
              {value === 'open' || value === 'all'
                ? t(`familyRequests.filter.${value}`)
                : t(`familyRequest.status.${value}`)}
            </option>
          ))}
        </SelectField>
      </div>

      <ErrorBanner message={requests.error} />
      <DataTable
        rows={requests.items}
        rowKey={(r) => r.id}
        loading={requests.loading}
        emptyMessage={t('familyRequests.none')}
        columns={[
          { header: t('familyRequests.sent'), cell: (r) => formatDate(r.submitted_at) },
          {
            header: t('common.student'),
            cell: (r) => `${r.student.name}${r.student.section ? `, ${sectionLabel(r.student.section)}` : ''}`,
          },
          { header: t('familyRequests.from'), cell: (r) => r.guardian.name },
          {
            header: t('familyRequests.request'),
            cell: (r) => `${t(`familyRequest.type.${r.type}`)} · ${t(`familyRequest.topic.${r.topic}`)}`,
          },
          { header: t('common.status'), cell: (r) => <RequestStatusBadge status={r.status} /> },
          { header: t('familyRequests.owner'), cell: (r) => r.owner ?? '—' },
          {
            header: t('common.actions'),
            cell: (r) => (
              <Link
                to={`/admin/family-requests/${r.id}`}
                aria-label={t('familyRequests.openAria', { guardian: r.guardian.name, student: r.student.name })}
                className="font-medium text-primary-700 hover:underline"
              >
                {t('familyRequests.open')}
              </Link>
            ),
          },
        ]}
      />
      <Pagination meta={requests.meta} onPageChange={setPage} />
    </section>
  )
}
