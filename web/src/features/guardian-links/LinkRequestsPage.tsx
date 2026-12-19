import { useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { LinkRequest } from '../../types/links'
import { sectionLabel } from '../academic-structure/sectionLabel'

/**
 * /admin/link-requests: families asking to see a child, oldest first. Each
 * verifier only sees requests for students in their sections; requests that
 * match no student need a school-wide verifier.
 */
export function LinkRequestsPage() {
  const { t, formatDate } = useI18n()
  const [status, setStatus] = useState('pending')
  const requests = useCollection<LinkRequest>(`/link-requests?status=${status}&per_page=100`)

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.linkRequests')}</h1>
        <p className="mt-1 max-w-2xl text-neutral-600">{t('linkRequests.intro')}</p>
      </div>

      <div className="max-w-xs">
        <SelectField label={t('linkRequests.show')} value={status} onChange={(e) => setStatus(e.target.value)}>
          {(['pending', 'approved', 'rejected', 'withdrawn', 'all'] as const).map((value) => (
            <option key={value} value={value}>
              {t(`linkRequests.filter.${value}`)}
            </option>
          ))}
        </SelectField>
      </div>

      <ErrorBanner message={requests.error} />
      {requests.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        <DataTable
          rows={requests.items}
          rowKey={(r) => r.id}
          emptyMessage={status === 'pending' ? t('linkRequests.nonePending') : t('linkRequests.none')}
          columns={[
            { header: t('linkRequests.sent'), cell: (r) => formatDate(r.submitted_at) },
            {
              header: t('linkRequests.family'),
              cell: (r) => t('linkRequests.familyCell', { name: r.guardian.name, relationship: r.claim.relationship }),
            },
            {
              header: t('linkRequests.asksFor'),
              cell: (r) => (
                <>
                  {r.claim.student_name} <span className="font-mono text-sm text-neutral-600">{r.claim.student_number}</span>
                </>
              ),
            },
            {
              header: t('linkRequests.record'),
              cell: (r) =>
                r.student ? (
                  `${r.student.name}${r.student.section ? `, ${sectionLabel(r.student.section)}` : ''}`
                ) : (
                  <span className="text-warning-800">{t('linkRequests.noStudent')}</span>
                ),
            },
            {
              header: t('linkRequests.action'),
              cell: (r) => (
                <Link
                  to={`/admin/link-requests/${r.id}`}
                  aria-label={t('linkRequests.reviewAria', { guardian: r.guardian.name, student: r.claim.student_name })}
                  className="text-sm font-medium text-primary-700 hover:underline"
                >
                  {t(r.status === 'pending' ? 'linkRequests.review' : 'linkRequests.view')}
                </Link>
              ),
            },
          ]}
        />
      )}
    </section>
  )
}
