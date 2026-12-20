import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Teacher } from '../../types/people'
import { AccountActions } from './AccountActions'
import { PasswordReset } from './PasswordReset'

const emptyForm = { name: '', email: '', staff_number: '', password: '' }

export function TeachersPage() {
  const { t } = useI18n()
  const teachers = useCollection<Teacher>('/teachers')
  const save = useApiAction()
  const change = useApiAction()
  const [form, setForm] = useState(emptyForm)
  const [resetting, setResetting] = useState<Teacher | null>(null)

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
    if (!window.confirm(t('teachers.deleteConfirm', { name: teacher.name }))) return
    if (await change.run('DELETE', `/teachers/${teacher.id}`)) await teachers.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.teachers')}</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <TextField
          label={t('common.name')}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label={t('common.email')}
          type="email"
          required
          autoComplete="off"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          errors={save.fieldErrors.email}
        />
        <TextField
          label={t('teachers.staffNumber')}
          value={form.staff_number}
          onChange={(e) => setForm({ ...form, staff_number: e.target.value })}
          errors={save.fieldErrors.staff_number}
        />
        <TextField
          label={t('common.firstPassword')}
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          errors={save.fieldErrors.password}
        />
        <div className="flex items-end whitespace-nowrap">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('teachers.add')}
          </PrimaryButton>
        </div>
        <div className="col-span-full space-y-3">
          <p className="text-sm text-neutral-600">{t('common.firstPasswordHint')}</p>
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={teachers.error ?? change.error} />
      {resetting && <PasswordReset key={resetting.id} account={resetting} onClose={() => setResetting(null)} />}
      <DataTable
        rows={teachers.items}
        loading={teachers.loading}
        rowKey={(row) => row.id}
        emptyMessage={t('teachers.empty')}
        columns={[
          { header: t('common.name'), cell: (row) => row.name },
          { header: t('common.email'), cell: (row) => row.email },
          { header: t('teachers.staffNumber'), cell: (row) => row.staff_number ?? '—' },
          { header: t('common.status'), cell: (row) => <StatusBadge active={row.is_active} /> },
          {
            header: t('common.actions'),
            cell: (row) => (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/admin/timetable?view=teacher&teacher=${row.id}`}
                  aria-label={t('timetable.weekOf', { name: row.name })}
                  className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                >
                  {t('nav.timetable')}
                </Link>
                <AccountActions
                  account={row}
                  busy={change.submitting}
                  onToggleActive={toggleActive}
                  onSetPassword={() => setResetting(row)}
                  onDelete={handleDelete}
                />
              </div>
            ),
          },
        ]}
      />
    </section>
  )
}
