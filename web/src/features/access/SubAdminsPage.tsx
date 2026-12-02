import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { SubAdmin } from '../../types/access'
import { scopeLabel } from './scopeLabel'

const emptyForm = { name: '', email: '', password: '' }

/** /admin/sub-admins: Main Admin only. Accounts start with no access. */
export function SubAdminsPage() {
  const subAdmins = useCollection<SubAdmin>('/sub-admins')
  const save = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/sub-admins', form)) {
      setForm(emptyForm)
      await subAdmins.reload()
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Sub-admin access</h1>
        <p className="mt-1 text-sm text-slate-600">
          A Sub-admin can only do what you grant, for the sections you choose. New accounts start with no access.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4">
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
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          errors={save.fieldErrors.email}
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
            Add Sub-admin
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={subAdmins.error} />
      <DataTable
        rows={subAdmins.items}
        loading={subAdmins.loading}
        rowKey={(s) => s.id}
        emptyMessage="No Sub-admins yet."
        columns={[
          {
            header: 'Name',
            cell: (s) => (
              <>
                <span className="font-medium text-slate-900">{s.name}</span>
                <span className="block text-xs text-slate-500">{s.email}</span>
              </>
            ),
          },
          { header: 'Status', cell: (s) => <StatusBadge active={s.is_active} /> },
          {
            header: 'Current access',
            cell: (s) =>
              s.grants.length === 0 ? (
                <span className="text-slate-500">None</span>
              ) : (
                <ul className="space-y-0.5">
                  {s.grants.map((g) => (
                    <li key={g.id}>
                      {g.capability_label} <span className="text-slate-500">· {scopeLabel(g)}</span>
                    </li>
                  ))}
                </ul>
              ),
          },
          {
            header: 'Actions',
            cell: (s) => (
              <Link
                to={`/admin/sub-admins/${s.id}`}
                aria-label={`Manage access for ${s.name}`}
                className="text-sm font-medium text-teal-700 hover:underline"
              >
                Manage
              </Link>
            ),
          },
        ]}
      />
    </section>
  )
}
