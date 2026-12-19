import { useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, SelectField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { FamilyRequest } from '../../types/requests'
import { sectionLabel } from '../academic-structure/sectionLabel'

const filters = ['open', 'resolved'] as const

/**
 * /teacher/requests: family requests the school handed to this teacher
 * (planning report v1.1, section 3, Teacher: "Family responses"), waiting
 * ones oldest first.
 */
export function TeacherRequestsPage() {
  const { t, formatDate } = useI18n()
  const [status, setStatus] = useState<(typeof filters)[number]>('open')
  const [page, setPage] = useState(1)
  const requests = useCollection<FamilyRequest>(`/my/family-requests?status=${status}&page=${page}`)

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
          {t('teacher.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('nav.familyRequests')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('teacherRequests.intro')}</p>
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
              {t(`teacherRequests.filter.${value}`)}
            </option>
          ))}
        </SelectField>
      </div>

      <ErrorBanner message={requests.error} />
      <DataTable
        rows={requests.items}
        rowKey={(r) => r.id}
        loading={requests.loading}
        emptyMessage={t(status === 'open' ? 'teacherRequests.none' : 'teacherRequests.noneAnswered')}
        columns={[
          {
            header: t('familyRequests.request'),
            cell: (r) => (
              <Link
                to={`/teacher/requests/${r.id}`}
                aria-label={t('familyRequests.openAria', { guardian: r.guardian.name, student: r.student.name })}
                className="font-medium text-primary-700 hover:underline"
              >
                {t(`familyRequest.type.${r.type}`)} · {t(`familyRequest.topic.${r.topic}`)}
              </Link>
            ),
          },
          {
            header: t('common.student'),
            cell: (r) => `${r.student.name}${r.student.section ? `, ${sectionLabel(r.student.section)}` : ''}`,
          },
          { header: t('familyRequests.from'), cell: (r) => r.guardian.name },
          { header: t('familyRequests.sent'), cell: (r) => formatDate(r.submitted_at) },
        ]}
      />
      <Pagination meta={requests.meta} onPageChange={setPage} />
    </section>
  )
}
