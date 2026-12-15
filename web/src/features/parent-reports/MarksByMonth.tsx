import { useState } from 'react'
import { SelectField } from '../../components/Form'
import { useI18n } from '../../i18n/I18nContext'
import type { ChildReports } from '../../types/parent'
import { MarksChart } from './MarksChart'

/** The marks of the published reports over one school year. Needs two reports: one month is no change. */
export function MarksByMonth({ reports }: { reports: ChildReports['reports'] }) {
  const { t } = useI18n()
  // Reports come newest first, so the first year is the latest.
  const years = [...new Set(reports.map((r) => r.academic_year))]
  const [chosen, setChosen] = useState<string | null>(null)
  const year = chosen ?? years[0]
  const months = reports
    .filter((r) => r.academic_year === year)
    .map((r) => ({ id: r.id, name: r.exam_period.name, starts_on: r.exam_period.starts_on, subjects: r.subjects }))
    .reverse()

  return (
    <section aria-labelledby="marks-heading" className="space-y-3">
      <div>
        <h2 id="marks-heading" className="text-lg font-semibold text-neutral-900">
          {t('marksChart.title')}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t('marksChart.intro')}</p>
      </div>
      {years.length > 1 && (
        <div className="max-w-xs">
          <SelectField label={t('marksChart.year')} value={year} onChange={(e) => setChosen(e.target.value)}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        {months.length < 2 ? (
          <p className="text-neutral-600">{t('marksChart.tooFew')}</p>
        ) : (
          <MarksChart key={year} months={months} caption={t('marksChart.caption', { year })} />
        )}
      </div>
    </section>
  )
}
