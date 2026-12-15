import { useState } from 'react'
import { SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Section } from '../../types/academic'
import { useAccess } from '../auth/useAccess'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { AttendanceSheet } from './AttendanceSheet'

/**
 * Administrators take or correct attendance in the sections they were given.
 * The register says which dates and rows they may change.
 */
export function AdminAttendancePage() {
  const { t } = useI18n()
  const sections = useCollection<Section>('/sections')
  const [sectionId, setSectionId] = useState('')
  const allowed = useAccess().sectionsFor(sections.items, 'attendance.record', 'attendance.correct')

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.attendance')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('adminAttendance.intro')}</p>
      </div>

      <div className="max-w-sm">
        <SelectField label={t('common.section')} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">{t('common.select')}</option>
          {allowed.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
        </SelectField>
      </div>

      {sectionId && <AttendanceSheet key={sectionId} sectionId={Number(sectionId)} />}
    </section>
  )
}
