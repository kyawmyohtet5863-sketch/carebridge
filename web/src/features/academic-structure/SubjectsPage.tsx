import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { Subject } from '../../types/academic'

const emptyForm = { code: '', name: '' }

export function SubjectsPage() {
  const subjects = useCollection<Subject>('/subjects')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/subjects', form)) {
      setForm(emptyForm)
      await subjects.reload()
    }
  }

  async function handleDelete(subject: Subject) {
    if (!window.confirm(`Delete ${subject.name}?`)) return
    if (await remove.run('DELETE', `/subjects/${subject.id}`)) await subjects.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Subjects</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <TextField
          label="Code"
          placeholder="HIST"
          required
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          errors={save.fieldErrors.code}
        />
        <TextField
          label="Name"
          placeholder="History"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            Add subject
          </PrimaryButton>
        </div>
        <div className="sm:col-span-3">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={subjects.error ?? remove.error} />
      <DataTable
        rows={subjects.items}
        loading={subjects.loading}
        rowKey={(s) => s.id}
        emptyMessage="No subjects yet."
        columns={[
          { header: 'Code', cell: (s) => <span className="font-mono">{s.code}</span> },
          { header: 'Name', cell: (s) => s.name },
          {
            header: 'Actions',
            cell: (s) => (
              <DangerButton onClick={() => handleDelete(s)} disabled={remove.submitting} aria-label={`Delete ${s.name}`}>
                Delete
              </DangerButton>
            ),
          },
        ]}
      />
    </section>
  )
}
