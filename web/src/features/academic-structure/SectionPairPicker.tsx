import { ErrorBanner, SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { MessageKey } from '../../i18n/en'
import type { Section } from '../../types/academic'
import { sectionLabel } from './sectionLabel'

interface SectionPairPickerProps {
  fromLabel: MessageKey
  toLabel: MessageKey
  from: string
  to: string
  onFrom: (id: string) => void
  onTo: (id: string) => void
}

/**
 * Two section choices, e.g. this year's class and next year's. Grouped by
 * year so the same class name in two years cannot be confused; the "from"
 * section is never offered as the target.
 */
export function SectionPairPicker({ fromLabel, toLabel, from, to, onFrom, onTo }: SectionPairPickerProps) {
  const { t } = useI18n()
  const sections = useCollection<Section>('/sections')
  const fromSection = sections.items.find((s) => String(s.id) === from)
  const years = [...new Map(sections.items.map((s) => [s.academic_year.id, s.academic_year])).values()]
  const options = (except?: Section) =>
    years.map((year) => (
      <optgroup key={year.id} label={year.name}>
        {sections.items
          .filter((s) => s.academic_year.id === year.id && s.id !== except?.id)
          .map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
      </optgroup>
    ))

  return (
    <>
      <ErrorBanner message={sections.error} />
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <SelectField label={t(fromLabel)} value={from} onChange={(e) => onFrom(e.target.value)}>
          <option value="">{t('common.select')}</option>
          {options()}
        </SelectField>
        <SelectField label={t(toLabel)} value={to} onChange={(e) => onTo(e.target.value)} disabled={!fromSection}>
          <option value="">{t('common.select')}</option>
          {options(fromSection)}
        </SelectField>
      </div>
    </>
  )
}
