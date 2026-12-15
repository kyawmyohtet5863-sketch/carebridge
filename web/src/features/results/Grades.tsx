import { useI18n } from '../../i18n/I18nContext'
import type { GradeBand } from '../../types/results'

/**
 * What the grades on a report mean: "A from 80% (Excellent) · B from 50% · …".
 * The grades and their meanings are the school's own words, shown as written.
 */
export function GradeKey({ bands }: { bands: GradeBand[] }) {
  const { t } = useI18n()
  if (bands.length === 0) return null
  return (
    <p className="text-xs text-neutral-600">
      {t('grades.key')}{' '}
      {bands
        .map((band) =>
          band.meaning
            ? t('grades.fromWithMeaning', { grade: band.grade, percent: band.min_percent, meaning: band.meaning })
            : t('grades.from', { grade: band.grade, percent: band.min_percent }),
        )
        .join(' · ')}
    </p>
  )
}
