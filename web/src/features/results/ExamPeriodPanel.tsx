import { Fragment, type ReactNode, useState } from 'react'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { ExamPeriod } from '../../types/results'
import { ExamPeriodSelect } from './ExamPeriodSelect'

interface ExamPeriodPanelProps {
  academicYearId: number
  /** Open on this period when it exists, e.g. from a link on the overview. */
  initialPeriodId?: number
  /** Rendered for the chosen period; re-created when the period changes. */
  children: (period: ExamPeriod) => ReactNode
}

/** Exam period picker for one academic year. Opens on the newest period, or the one asked for. */
export function ExamPeriodPanel({ academicYearId, initialPeriodId, children }: ExamPeriodPanelProps) {
  const { t } = useI18n()
  const periods = useCollection<ExamPeriod>(`/exam-periods?academic_year_id=${academicYearId}`)
  const [chosenId, setChosenId] = useState<number | null>(initialPeriodId ?? null)
  const period = periods.items.find((p) => p.id === chosenId) ?? periods.items[0] ?? null

  if (periods.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (periods.error) return <ErrorBanner message={periods.error} />
  if (!period) {
    return (
      <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">
        {t('examPeriod.none')}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <ExamPeriodSelect periods={periods.items} value={period.id} onChange={setChosenId} />
      </div>
      {/* Keyed so nothing typed for one period carries over to another. */}
      <Fragment key={period.id}>{children(period)}</Fragment>
    </div>
  )
}
