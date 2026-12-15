import { useState } from 'react'
import { SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import type { Section } from '../../types/academic'
import { useAccess } from '../auth/useAccess'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { AttendanceSheet } from './AttendanceSheet'

/** Administrators can view and correct attendance for any section and date. */
export function AdminAttendancePage() {
  const sections = useCollection<Section>('/sections')
  const [sectionId, setSectionId] = useState('')
  const allowed = useAccess().sectionsFor(sections.items, 'attendance.correct')

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Attendance</h1>
        <p className="mt-1 text-sm text-slate-600">
          View and correct attendance for any section. Teachers can only change the last few days.
        </p>
      </div>

      <div className="max-w-sm">
        <SelectField label="Section" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">Select…</option>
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
