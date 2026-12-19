import { useI18n } from '../../i18n/I18nContext'
import type { SupportGoalStatus } from '../../types/support'

const statusStyle: Record<SupportGoalStatus, string> = {
  proposed: 'bg-accent-50 text-accent-900',
  agreed: 'bg-primary-50 text-primary-800',
  active: 'bg-primary-50 text-primary-800',
  reviewed: 'bg-primary-50 text-primary-800',
  completed: 'bg-neutral-100 text-neutral-700',
  closed: 'bg-neutral-100 text-neutral-700',
}

export function GoalStatusBadge({ status }: { status: SupportGoalStatus }) {
  const { t } = useI18n()
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${statusStyle[status]}`}>
      {t(`support.status.${status}`)}
    </span>
  )
}
