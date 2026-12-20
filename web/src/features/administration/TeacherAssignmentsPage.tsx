import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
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
  const { t } = useI18n()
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

  const activeTeachers = teachers.items.filter((teacher) => teacher.is_active)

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
    if (!window.confirm(t('assignments.removeConfirm', { label }))) return
    if (await change.run('DELETE', `/teacher-assignments/${assignment.id}`)) await assignments.reload()
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.assignments')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('assignments.intro')}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-4">
        <SelectField
          label={t('common.teacher')}
          required
          value={form.teacher_id}
          onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
          errors={save.fieldErrors.teacher_id}
        >
          <option value="">{t('common.select')}</option>
          {activeTeachers.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('common.section')}
          required
          value={form.section_id}
          onChange={(e) => setForm({ ...form, section_id: e.target.value })}
          errors={save.fieldErrors.section_id}
        >
          <option value="">{t('common.select')}</option>
          {allowedSections.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('common.subject')}
          required
          value={form.subject_id}
          onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
          errors={save.fieldErrors.subject_id}
        >
          <option value="">{t('common.select')}</option>
          {subjects.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('assignments.assign')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <div className="max-w-xs">
        <SelectField label={t('assignments.filter')} value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
          <option value="">{t('assignments.allTeachers')}</option>
          {teachers.items.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.name}
            </option>
          ))}
        </SelectField>
      </div>

      <ErrorBanner message={assignments.error ?? change.error} />
      <DataTable
        rows={assignments.items}
        loading={assignments.loading}
        rowKey={(a) => a.id}
        emptyMessage={t('assignments.empty')}
        columns={[
          { header: t('common.section'), cell: (a) => sectionLabel(a.section) },
          { header: t('common.subject'), cell: (a) => a.subject.name },
          { header: t('common.teacher'), cell: (a) => a.teacher?.name },
          { header: t('common.status'), cell: (a) => <StatusBadge active={a.is_active} /> },
          {
            header: t('common.actions'),
            cell: (a) => {
              const label = `${a.teacher?.name} ${a.subject.name} ${a.section.class.name} ${a.section.name}`
              return (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(a)}
                    disabled={change.submitting}
                    aria-label={t(a.is_active ? 'common.deactivateAria' : 'common.reactivateAria', { name: label })}
                    className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
                  >
                    {t(a.is_active ? 'common.deactivate' : 'common.reactivate')}
                  </button>
                  <DangerButton onClick={() => handleRemove(a)} disabled={change.submitting} aria-label={t('assignments.removeAria', { label })}>
                    {t('common.remove')}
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
