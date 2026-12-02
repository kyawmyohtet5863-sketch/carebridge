import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useResource } from '../../hooks/useResource'
import type { Section } from '../../types/academic'
import type { Guardian, LinkedGuardian, Student } from '../../types/people'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAccess } from '../auth/useAccess'

/**
 * One student: status, section, and the guardian links that decide which
 * parents can see this student's reports.
 */
export function StudentDetailPage() {
  const { studentId = '' } = useParams()
  const navigate = useNavigate()
  const student = useResource<Student>(`/students/${studentId}`)
  const sections = useCollection<Section>('/sections')
  const access = useAccess()

  const update = useApiAction()
  const remove = useApiAction()

  if (student.loading) return <p role="status">Loading…</p>
  if (!student.data) {
    return (
      <section className="space-y-4">
        <ErrorBanner message={student.status === 404 ? 'Student not found.' : student.error} />
        <Link to="/admin/students" className="text-teal-700 underline">
          Back to students
        </Link>
      </section>
    )
  }

  const current = student.data
  // A Sub-admin may only move the student between sections they hold.
  const movableTo = access.sectionsFor(sections.items, 'students.manage')

  async function patch(body: Record<string, unknown>) {
    if (await update.run('PATCH', `/students/${current.id}`, body)) await student.reload()
  }

  async function handleDelete() {
    if (!window.confirm(`Delete ${current.name}? This cannot be undone.`)) return
    if (await remove.run('DELETE', `/students/${current.id}`)) navigate('/admin/students', { replace: true })
  }

  return (
    <section className="space-y-8">
      <div>
        <Link to="/admin/students" className="text-sm text-teal-700 hover:underline">
          ← Students
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{current.name}</h1>
          <StatusBadge active={current.is_active} />
        </div>
        <p className="mt-1 text-slate-600">
          <span className="font-mono">{current.student_number}</span>
          {current.date_of_birth && <> · Born {current.date_of_birth}</>}
        </p>
      </div>

      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium text-slate-900">Enrollment and status</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Section"
            value={current.section?.id ?? ''}
            onChange={(e) => e.target.value && patch({ section_id: Number(e.target.value) })}
            errors={update.fieldErrors.section_id}
            disabled={update.submitting}
          >
            {!current.section && <option value="">Not enrolled</option>}
            {movableTo.map((s) => (
              <option key={s.id} value={s.id}>
                {sectionLabel(s)}
              </option>
            ))}
          </SelectField>
          <div className="flex items-end gap-3">
            <button
              type="button"
              onClick={() => patch({ is_active: !current.is_active })}
              disabled={update.submitting}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              {current.is_active ? 'Deactivate' : 'Reactivate'}
            </button>
            <DangerButton onClick={handleDelete} disabled={remove.submitting}>
              Delete student
            </DangerButton>
          </div>
        </div>
        <ErrorBanner message={update.error ?? remove.error} />
      </div>

      {/* Guardian links decide what families can see: Main Admin only. */}
      {access.isMainAdmin && <GuardianLinks student={current} onChanged={student.reload} />}
    </section>
  )
}

/** Link and unlink guardians. Only the Main Admin sees this (the API also refuses everyone else). */
function GuardianLinks({ student, onChanged }: { student: Student; onChanged: () => Promise<void> }) {
  // Prototype: loads up to 100 guardians for the picker. Replace with a search box as the school grows.
  const guardians = useCollection<Guardian>('/guardians?per_page=100')
  const link = useApiAction()
  const unlink = useApiAction()
  const [linkForm, setLinkForm] = useState({ guardian_id: '', relationship: '' })

  const linked = student.guardians ?? []
  const linkable = guardians.items.filter((g) => !linked.some((l) => l.id === g.id))

  async function handleLink(event: FormEvent) {
    event.preventDefault()
    const body = { guardian_id: linkForm.guardian_id, relationship: linkForm.relationship || null }
    if (await link.run('POST', `/students/${student.id}/guardians`, body)) {
      setLinkForm({ guardian_id: '', relationship: '' })
      await onChanged()
    }
  }

  async function handleUnlink(guardian: LinkedGuardian) {
    if (!window.confirm(`Remove ${guardian.name} as a guardian of ${student.name}? They will no longer see this student.`)) {
      return
    }
    if (await unlink.run('DELETE', `/students/${student.id}/guardians/${guardian.id}`)) await onChanged()
  }

  return (
      <div className="space-y-4">
        <h2 className="text-lg font-medium text-slate-900">Guardians</h2>
        <p className="text-sm text-slate-600">Only linked guardians can see this student&apos;s published reports.</p>

        <ErrorBanner message={unlink.error} />
        <DataTable
          rows={linked}
          rowKey={(g) => g.id}
          emptyMessage="No guardians linked yet."
          columns={[
            { header: 'Name', cell: (g) => g.name },
            { header: 'Relationship', cell: (g) => g.relationship ?? '—' },
            { header: 'Email', cell: (g) => g.email },
            { header: 'Phone', cell: (g) => g.phone ?? '—' },
            {
              header: 'Actions',
              cell: (g) => (
                <DangerButton onClick={() => handleUnlink(g)} disabled={unlink.submitting} aria-label={`Unlink ${g.name}`}>
                  Unlink
                </DangerButton>
              ),
            },
          ]}
        />

        <form onSubmit={handleLink} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
          <SelectField
            label="Guardian"
            required
            value={linkForm.guardian_id}
            onChange={(e) => setLinkForm({ ...linkForm, guardian_id: e.target.value })}
            errors={link.fieldErrors.guardian_id}
          >
            <option value="">Select…</option>
            {linkable.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.email})
              </option>
            ))}
          </SelectField>
          <TextField
            label="Relationship"
            placeholder="mother, father, grandparent…"
            value={linkForm.relationship}
            onChange={(e) => setLinkForm({ ...linkForm, relationship: e.target.value })}
            errors={link.fieldErrors.relationship}
          />
          <div className="flex items-end">
            <PrimaryButton type="submit" disabled={link.submitting}>
              Link guardian
            </PrimaryButton>
          </div>
          <div className="sm:col-span-3">
            <ErrorBanner message={link.error ?? guardians.error} />
          </div>
        </form>
      </div>
  )
}
