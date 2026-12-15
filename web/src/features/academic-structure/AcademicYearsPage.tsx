import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { AcademicYear } from '../../types/academic'

const emptyForm = { name: '', starts_on: '', ends_on: '', is_current: false }

export function AcademicYearsPage() {
  const years = useCollection<AcademicYear>('/academic-years')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/academic-years', form)) {
      setForm(emptyForm)
      await years.reload()
    }
  }

  async function handleDelete(year: AcademicYear) {
    if (!window.confirm(`Delete academic year ${year.name}?`)) return
    if (await remove.run('DELETE', `/academic-years/${year.id}`)) await years.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Academic years</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <TextField
          label="Name"
          placeholder="2027-2028"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label="Starts on"
          type="date"
          required
          value={form.starts_on}
          onChange={(e) => setForm({ ...form, starts_on: e.target.value })}
          errors={save.fieldErrors.starts_on}
        />
        <TextField
          label="Ends on"
          type="date"
          required
          value={form.ends_on}
          onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
          errors={save.fieldErrors.ends_on}
        />
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_current}
              onChange={(e) => setForm({ ...form, is_current: e.target.checked })}
            />
            Current year
          </label>
          <PrimaryButton type="submit" disabled={save.submitting}>
            Add year
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={years.error ?? remove.error} />
      <DataTable
        rows={years.items}
        loading={years.loading}
        rowKey={(y) => y.id}
        emptyMessage="No academic years yet."
        columns={[
          { header: 'Name', cell: (y) => y.name },
          { header: 'Starts', cell: (y) => y.starts_on },
          { header: 'Ends', cell: (y) => y.ends_on },
          { header: 'Status', cell: (y) => (y.is_current ? <span className="font-medium text-teal-700">Current</span> : '') },
          {
            header: 'Actions',
            cell: (y) => (
              <DangerButton onClick={() => handleDelete(y)} disabled={remove.submitting} aria-label={`Delete ${y.name}`}>
                Delete
              </DangerButton>
            ),
          },
        ]}
      />
    </section>
  )
}
