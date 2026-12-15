import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { Teacher } from '../../types/people'
import { AccountActions } from './AccountActions'

const emptyForm = { name: '', email: '', staff_number: '', password: '' }

export function TeachersPage() {
  const teachers = useCollection<Teacher>('/teachers')
  const save = useApiAction()
  const change = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/teachers', { ...form, staff_number: form.staff_number || null })) {
      setForm(emptyForm)
      await teachers.reload()
    }
  }

  async function toggleActive(teacher: { id: string; is_active: boolean }) {
    if (await change.run('PATCH', `/teachers/${teacher.id}`, { is_active: !teacher.is_active })) await teachers.reload()
  }

  async function handleDelete(teacher: { id: string; name: string }) {
    if (!window.confirm(`Delete ${teacher.name}'s account?`)) return
    if (await change.run('DELETE', `/teachers/${teacher.id}`)) await teachers.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Teachers</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <TextField
          label="Name"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label="Email"
          type="email"
          required
          autoComplete="off"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          errors={save.fieldErrors.email}
        />
        <TextField
          label="Staff number"
          value={form.staff_number}
          onChange={(e) => setForm({ ...form, staff_number: e.target.value })}
          errors={save.fieldErrors.staff_number}
        />
        <TextField
          label="First password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          errors={save.fieldErrors.password}
        />
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            Add teacher
          </PrimaryButton>
        </div>
        <div className="sm:col-span-5">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={teachers.error ?? change.error} />
      <DataTable
        rows={teachers.items}
        loading={teachers.loading}
        rowKey={(t) => t.id}
        emptyMessage="No teachers yet."
        columns={[
          { header: 'Name', cell: (t) => t.name },
          { header: 'Email', cell: (t) => t.email },
          { header: 'Staff number', cell: (t) => t.staff_number ?? '—' },
          { header: 'Status', cell: (t) => <StatusBadge active={t.is_active} /> },
          {
            header: 'Actions',
            cell: (t) => (
              <AccountActions account={t} busy={change.submitting} onToggleActive={toggleActive} onDelete={handleDelete} />
            ),
          },
        ]}
      />
    </section>
  )
}
