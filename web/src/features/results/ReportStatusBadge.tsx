import { useI18n } from '../../i18n/I18nContext'
import type { ReportStatus } from '../../types/results'

const style: Record<ReportStatus, string> = {
  draft: 'bg-neutral-100 text-neutral-700',
  submitted: 'bg-warning-50 text-warning-900',
  returned: 'bg-danger-50 text-danger-800',
  published: 'bg-primary-50 text-primary-800',
  archived: 'bg-neutral-100 text-neutral-600',
}

/** A report's workflow state. `null` means nothing has been entered yet. */
export function ReportStatusBadge({ status }: { status: ReportStatus | null }) {
  const { t } = useI18n()
  if (!status) {
    return <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-neutral-500 ring-1 ring-neutral-200">{t('reportStatus.none')}</span>
  }
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style[status]}`}>{t(`reportStatus.${status}`)}</span>
}
