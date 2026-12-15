import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { Section, Subject } from '../../types/academic'
import type { TeacherAssignment } from '../../types/assignments'
import type { Teacher } from '../../types/people'
import { useAccess } from '../auth/useAccess'
import { sectionLabel } from '../academic-structure/sectionLabel'

const emptyForm = { teacher_id: '', section_id: '', subject_id: '' }

/**
 * Who teaches which subject in which section. A teacher can only record
 * attendance and results for their active assignments.
 */
export function TeacherAssignmentsPage() {
  const [teacherFilter, setTeacherFilter] = useState('')
  const assignments = useCollection<TeacherAssignment>(
    teacherFilter ? `/teacher-assignments?teacher_id=${teacherFilter}` : '/teacher-assignments',
  )
  const teachers = useCollection<Teacher>('/teachers')
  const sections = useCollection<Section>('/sections')
  const allowedSections = useAccess().sectionsFor(sections.items, 'assignments.manage')
  const subjects = useCollection<Subject>('/subjects')
  const save = useApiAction()
  const change = useApiAction()
  const [form, setForm] = useState(emptyForm)

  const activeTeachers = teachers.items.filter((t) => t.is_active)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const body = {
      teacher_id: form.teacher_id,
      section_id: Number(form.section_id),
      subject_id: Number(form.subject_id),
    }
    if (await save.run('POST', '/teacher-assignments', body)) {
      // Keep teacher and section selected: admins usually assign several subjects in a row.
      setForm({ ...form, subject_id: '' })
      await assignments.reload()
    }
  }

  async function toggleActive(assignment: TeacherAssignment) {
    const body = { is_active: !assignment.is_active }
    if (await change.run('PATCH', `/teacher-assignments/${assignment.id}`, body)) await assignments.reload()
  }

  async function handleRemove(assignment: TeacherAssignment) {
    const label = `${assignment.teacher?.name} – ${assignment.subject.name}, ${sectionLabel(assignment.section)}`
    if (!window.confirm(`Remove assignment: ${label}?`)) return
    if (await change.run('DELETE', `/teacher-assignments/${assignment.id}`)) await assignments.reload()
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Teacher assignments</h1>
        <p className="mt-1 text-sm text-slate-600">
          Teachers can only record attendance and results for their active assignments.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <SelectField
          label="Teacher"
          required
          value={form.teacher_id}
          onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
          errors={save.fieldErrors.teacher_id}
        >
          <option value="">Select…</option>
          {activeTeachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Section"
          required
          value={form.section_id}
          onChange={(e) => setForm({ ...form, section_id: e.target.value })}
          errors={save.fieldErrors.section_id}
        >
          <option value="">Select…</option>
          {allowedSections.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Subject"
          required
          value={form.subject_id}
          onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
          errors={save.fieldErrors.subject_id}
        >
          <option value="">Select…</option>
          {subjects.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            Assign
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <div className="max-w-xs">
        <SelectField label="Show assignments for" value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
          <option value="">All teachers</option>
          {teachers.items.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
      </div>

      <ErrorBanner message={assignments.error ?? change.error} />
      <DataTable
        rows={assignments.items}
        loading={assignments.loading}
        rowKey={(a) => a.id}
        emptyMessage="No assignments yet."
        columns={[
          { header: 'Section', cell: (a) => sectionLabel(a.section) },
          { header: 'Subject', cell: (a) => a.subject.name },
          { header: 'Teacher', cell: (a) => a.teacher?.name },
          { header: 'Status', cell: (a) => <StatusBadge active={a.is_active} /> },
          {
            header: 'Actions',
            cell: (a) => {
              const label = `${a.teacher?.name} ${a.subject.name} ${a.section.class.name} ${a.section.name}`
              return (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => toggleActive(a)}
                    disabled={change.submitting}
                    aria-label={`${a.is_active ? 'Deactivate' : 'Reactivate'} ${label}`}
                    className="rounded-md px-2 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    {a.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                  <DangerButton onClick={() => handleRemove(a)} disabled={change.submitting} aria-label={`Remove ${label}`}>
                    Remove
                  </DangerButton>
                </div>
              )
            },
          },
        ]}
      />
    </section>
  )
}
