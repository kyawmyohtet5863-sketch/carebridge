import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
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
  const list = useResource<ReportList>(`/monthly-reports?section_id=${sectionId}&exam_period_id=${periodId}`)

  if (list.loading) {
    return (
      <p role="status" className="text-slate-600">
        Loading…
      </p>
    )
  }
  if (!list.data) return <ErrorBanner message={list.error} />

  const { students, subjects_required: required } = list.data
  const waiting = students.filter((s) => s.report?.status === 'submitted').length

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {required === 0
          ? 'No subjects are assigned to this section yet, so reports cannot be submitted.'
          : `Each report needs a mark in ${required} ${required === 1 ? 'subject' : 'subjects'}.`}
        {waiting > 0 && ` ${waiting} awaiting approval.`}
      </p>
      <DataTable
        rows={students}
        rowKey={(s) => s.id}
        emptyMessage="No students are enrolled in this section."
        columns={[
          {
            header: 'Student',
            cell: (s) => (
              <>
                <span className="font-medium text-slate-900">{s.name}</span>
                <span className="block font-mono text-xs text-slate-500">{s.student_number}</span>
              </>
            ),
          },
          { header: 'Marks', cell: (s) => `${s.marks_entered} of ${required}` },
          { header: 'Status', cell: (s) => <ReportStatusBadge status={s.report?.status ?? null} /> },
          {
            header: 'Report',
            cell: (s) =>
              s.report ? (
                <Link
                  to={`${reportPath}/${s.report.id}`}
                  aria-label={`Open report for ${s.name}`}
                  className="text-sm font-medium text-teal-700 hover:underline"
                >
                  Open
                </Link>
              ) : (
                <span className="text-sm text-slate-500">No marks yet</span>
              ),
          },
        ]}
      />
    </div>
  )
}
