import { SelectField } from '../../components/Form'
import { useI18n } from '../../i18n/I18nContext'
import type { ExamPeriod } from '../../types/results'

interface ExamPeriodSelectProps {
  periods: ExamPeriod[]
  value: number | null
  onChange: (id: number) => void
}

/** Exam periods of one academic year, newest first (the API's order). */
export function ExamPeriodSelect({ periods, value, onChange }: ExamPeriodSelectProps) {
  const { t } = useI18n()
  return (
    <SelectField label={t('examPeriod.label')} value={value ?? ''} onChange={(e) => e.target.value && onChange(Number(e.target.value))}>
      {value === null && <option value="">{t('common.select')}</option>}
      {periods.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </SelectField>
  )
}
