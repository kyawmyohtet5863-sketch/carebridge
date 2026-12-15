import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { Guardian } from '../../types/people'
import { AccountActions } from './AccountActions'

const emptyForm = { name: '', email: '', phone: '', password: '' }

export function GuardiansPage() {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page) })
  if (query) params.set('q', query)

  const guardians = useCollection<Guardian>(`/guardians?${params}`)
  const save = useApiAction()
  const change = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/guardians', { ...form, phone: form.phone || null })) {
      setForm(emptyForm)
      await guardians.reload()
    }
  }

  async function toggleActive(guardian: { id: string; is_active: boolean }) {
    if (await change.run('PATCH', `/guardians/${guardian.id}`, { is_active: !guardian.is_active })) await guardians.reload()
  }

  async function handleDelete(guardian: { id: string; name: string }) {
    if (!window.confirm(`Delete ${guardian.name}'s account? Their links to students will also be removed.`)) return
    if (await change.run('DELETE', `/guardians/${guardian.id}`)) await guardians.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Parents and guardians</h1>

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
          label="Phone"
          type="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          errors={save.fieldErrors.phone}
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
            Add guardian
          </PrimaryButton>
        </div>
        <div className="sm:col-span-5">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <p className="text-sm text-slate-600">Link guardians to children from each student&apos;s page.</p>
      <SearchInput
        label="Search by name or email"
        onSearch={(term) => {
          setQuery(term)
          setPage(1)
        }}
      />
      <ErrorBanner message={guardians.error ?? change.error} />
      <DataTable
        rows={guardians.items}
        loading={guardians.loading}
        rowKey={(g) => g.id}
        emptyMessage={query ? 'No guardians match your search.' : 'No guardians yet.'}
        columns={[
          { header: 'Name', cell: (g) => g.name },
          { header: 'Email', cell: (g) => g.email },
          { header: 'Phone', cell: (g) => g.phone ?? '—' },
          { header: 'Status', cell: (g) => <StatusBadge active={g.is_active} /> },
          {
            header: 'Actions',
            cell: (g) => (
              <AccountActions account={g} busy={change.submitting} onToggleActive={toggleActive} onDelete={handleDelete} />
            ),
          },
        ]}
      />
      <Pagination meta={guardians.meta} onPageChange={setPage} />
    </section>
  )
}
