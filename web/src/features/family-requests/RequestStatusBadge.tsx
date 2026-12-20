import { useI18n } from '../../i18n/I18nContext'
import type { FamilyRequestStatus } from '../../types/requests'

const styles: Record<FamilyRequestStatus, string> = {
  submitted: 'bg-warning-50 text-warning-800',
  in_progress: 'bg-accent-50 text-accent-900',
  resolved: 'bg-primary-50 text-primary-800',
  withdrawn: 'bg-neutral-100 text-neutral-600',
}

export function RequestStatusBadge({ status }: { status: FamilyRequestStatus }) {
  const { t } = useI18n()
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}>
      {t(`familyRequest.status.${status}`)}
    </span>
  )
}
