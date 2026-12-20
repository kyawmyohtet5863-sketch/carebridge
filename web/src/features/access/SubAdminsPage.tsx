import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import { codeLabel } from '../../i18n/labels'
import type { SubAdmin } from '../../types/access'
import { scopeLabel } from './scopeLabel'

const emptyForm = { name: '', email: '', password: '' }

/** /admin/sub-admins: Main Admin only. Accounts start with no access. */
export function SubAdminsPage() {
  const { t } = useI18n()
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
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.subAdmins')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('subAdmins.intro')}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-4">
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
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          errors={save.fieldErrors.email}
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
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('subAdmins.add')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4 space-y-3">
          <p className="text-sm text-neutral-600">{t('common.firstPasswordHint')}</p>
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={subAdmins.error} />
      <DataTable
        rows={subAdmins.items}
        loading={subAdmins.loading}
        rowKey={(s) => s.id}
        emptyMessage={t('subAdmins.empty')}
        columns={[
          {
            header: t('common.name'),
            cell: (s) => (
              <>
                <span className="font-medium text-neutral-900">{s.name}</span>
                <span className="block text-xs text-neutral-500">{s.email}</span>
              </>
            ),
          },
          { header: t('common.status'), cell: (s) => <StatusBadge active={s.is_active} /> },
          {
            header: t('subAdmins.currentAccess'),
            cell: (s) =>
              s.grants.length === 0 ? (
                <span className="text-neutral-500">{t('subAdmins.none')}</span>
              ) : (
                <ul className="space-y-0.5">
                  {s.grants.map((g) => (
                    <li key={g.id}>
                      {codeLabel(t, 'capability.', g.capability, g.capability_label)}{' '}
                      <span className="text-neutral-500">· {scopeLabel(g, t)}</span>
                    </li>
                  ))}
                </ul>
              ),
          },
          {
            header: t('common.actions'),
            cell: (s) => (
              <Link
                to={`/admin/sub-admins/${s.id}`}
                aria-label={t('subAdmins.manageAria', { name: s.name })}
                className="text-sm font-medium text-primary-700 hover:underline"
              >
                {t('subAdmins.manage')}
              </Link>
            ),
          },
        ]}
      />
    </section>
  )
}
