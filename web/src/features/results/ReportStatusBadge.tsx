import { type ReportStatus, reportStatusLabels } from '../../types/results'

const style: Record<ReportStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-amber-50 text-amber-900',
  returned: 'bg-red-50 text-red-800',
  published: 'bg-teal-50 text-teal-800',
  archived: 'bg-slate-100 text-slate-500',
}

/** A report's workflow state. `null` means nothing has been entered yet. */
export function ReportStatusBadge({ status }: { status: ReportStatus | null }) {
  if (!status) {
    return <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">Not started</span>
  }
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style[status]}`}>{reportStatusLabels[status]}</span>
}
