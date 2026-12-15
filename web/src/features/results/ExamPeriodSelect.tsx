import { SelectField } from '../../components/Form'
import type { ExamPeriod } from '../../types/results'

interface ExamPeriodSelectProps {
  periods: ExamPeriod[]
  value: number | null
  onChange: (id: number) => void
}

/** Exam periods of one academic year, newest first (the API's order). */
export function ExamPeriodSelect({ periods, value, onChange }: ExamPeriodSelectProps) {
  return (
    <SelectField label="Exam period" value={value ?? ''} onChange={(e) => e.target.value && onChange(Number(e.target.value))}>
      {value === null && <option value="">Select…</option>}
      {periods.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </SelectField>
  )
}
