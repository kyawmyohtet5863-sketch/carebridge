import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { ReportList } from '../../types/results'
import { ReportStatusBadge } from './ReportStatusBadge'

interface ReportListTableProps {
  sectionId: number
  periodId: number
  /** Where a report opens, e.g. "/admin/reports". The report id is appended. */
  reportPath: string
}

/** Every student in a section with their report's progress for one exam period. */
export function ReportListTable({ sectionId, periodId, reportPath }: ReportListTableProps) {
  const { t } = useI18n()
  const list = useResource<ReportList>(`/monthly-reports?section_id=${sectionId}&exam_period_id=${periodId}`)

  if (list.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!list.data) return <ErrorBanner message={list.error} />

  const { students, subjects_required: required } = list.data
  const waiting = students.filter((s) => s.report?.status === 'submitted').length

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">
        {required === 0
          ? t('reportList.noSubjects')
          : required === 1
            ? t('reportList.needs.one')
            : t('reportList.needs.other', { count: required })}
        {waiting > 0 && ` ${t('reportList.waiting', { count: waiting })}`}
      </p>
      <DataTable
        rows={students}
        rowKey={(s) => s.id}
        emptyMessage={t('common.noStudentsEnrolled')}
        columns={[
          {
            header: t('common.student'),
            cell: (s) => (
              <>
                <span className="font-medium text-neutral-900">{s.name}</span>
                <span className="block font-mono text-xs text-neutral-500">{s.student_number}</span>
              </>
            ),
          },
          { header: t('reportList.marks'), cell: (s) => t('reportList.marksCell', { entered: s.marks_entered, required }) },
          { header: t('common.status'), cell: (s) => <ReportStatusBadge status={s.report?.status ?? null} /> },
          {
            header: t('receipt.column'),
            cell: (s) =>
              !s.receipts
                ? '—'
                : s.receipts.guardians === 0
                  ? t('receipt.noGuardians')
                  : t('receipt.count', s.receipts),
          },
          {
            header: t('marks.report'),
            cell: (s) =>
              s.report ? (
                <Link
                  to={`${reportPath}/${s.report.id}`}
                  aria-label={t('reportList.openAria', { name: s.name })}
                  className="text-sm font-medium text-primary-700 hover:underline"
                >
                  {t('reportList.open')}
                </Link>
              ) : (
                <span className="text-sm text-neutral-500">{t('reportList.noMarks')}</span>
              ),
          },
        ]}
      />
    </div>
  )
}
