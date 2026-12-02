import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { AcademicYear } from '../../types/academic'
import type { ExamPeriod } from '../../types/results'

const emptyForm = { academic_year_id: '', name: '', starts_on: '', ends_on: '', max_mark: '100' }

/** /admin/exam-periods: the periods that marks and monthly reports belong to. */
export function ExamPeriodsPage() {
  const periods = useCollection<ExamPeriod>('/exam-periods')
  const years = useCollection<AcademicYear>('/academic-years')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const created = await save.run('POST', '/exam-periods', {
      ...form,
      academic_year_id: Number(form.academic_year_id),
      max_mark: Number(form.max_mark),
    })
    if (created) {
      setForm({ ...emptyForm, academic_year_id: form.academic_year_id })
      await periods.reload()
    }
  }

  async function handleDelete(period: ExamPeriod) {
    if (!window.confirm(`Delete exam period ${period.name}?`)) return
    if (await remove.run('DELETE', `/exam-periods/${period.id}`)) await periods.reload()
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Exam periods</h1>
        <p className="mt-1 text-sm text-slate-600">
          Teachers enter marks for an exam period, and each student gets one monthly report per period. The maximum
          mark cannot change once marks have been entered.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <SelectField
          label="Academic year"
          required
          value={form.academic_year_id}
          onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
          errors={save.fieldErrors.academic_year_id}
        >
          <option value="">Select…</option>
          {years.items.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Name"
          placeholder="December 2026"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label="Maximum mark"
          type="number"
          min="1"
          max="999.99"
          step="0.01"
          required
          value={form.max_mark}
          onChange={(e) => setForm({ ...form, max_mark: e.target.value })}
          errors={save.fieldErrors.max_mark}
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
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            Add exam period
          </PrimaryButton>
        </div>
        <div className="sm:col-span-3">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={periods.error ?? remove.error} />
      <DataTable
        rows={periods.items}
        loading={periods.loading}
        rowKey={(p) => p.id}
        emptyMessage="No exam periods yet."
        columns={[
          { header: 'Name', cell: (p) => p.name },
          { header: 'Academic year', cell: (p) => p.academic_year?.name ?? '' },
          { header: 'Dates', cell: (p) => `${p.starts_on} to ${p.ends_on}` },
          { header: 'Maximum mark', cell: (p) => p.max_mark },
          {
            header: 'Actions',
            cell: (p) => (
              <DangerButton onClick={() => handleDelete(p)} disabled={remove.submitting} aria-label={`Delete ${p.name}`}>
                Delete
              </DangerButton>
            ),
          },
        ]}
      />
    </section>
  )
}
