import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Guardian } from '../../types/people'
import { AccountActions } from './AccountActions'
import { PasswordReset } from './PasswordReset'

const emptyForm = { name: '', email: '', phone: '', password: '' }

export function GuardiansPage() {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page) })
  if (query) params.set('q', query)

  const guardians = useCollection<Guardian>(`/guardians?${params}`)
  const save = useApiAction()
  const change = useApiAction()
  const [form, setForm] = useState(emptyForm)
  const [resetting, setResetting] = useState<Guardian | null>(null)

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
    if (!window.confirm(t('guardians.deleteConfirm', { name: guardian.name }))) return
    if (await change.run('DELETE', `/guardians/${guardian.id}`)) await guardians.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.guardians')}</h1>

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
          label={t('common.phone')}
          type="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          errors={save.fieldErrors.phone}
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
            {t('guardians.add')}
          </PrimaryButton>
        </div>
        <div className="col-span-full space-y-3">
          <p className="text-sm text-neutral-600">{t('common.firstPasswordHint')}</p>
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <p className="text-sm text-neutral-600">{t('guardians.hint')}</p>
      <SearchInput
        label={t('guardians.search')}
        onSearch={(term) => {
          setQuery(term)
          setPage(1)
        }}
      />
      <ErrorBanner message={guardians.error ?? change.error} />
      {resetting && <PasswordReset key={resetting.id} account={resetting} onClose={() => setResetting(null)} />}
      <DataTable
        rows={guardians.items}
        loading={guardians.loading}
        rowKey={(g) => g.id}
        emptyMessage={query ? t('guardians.noMatch') : t('guardians.empty')}
        columns={[
          { header: t('common.name'), cell: (g) => g.name },
          { header: t('common.email'), cell: (g) => g.email },
          { header: t('common.phone'), cell: (g) => g.phone ?? '—' },
          { header: t('common.status'), cell: (g) => <StatusBadge active={g.is_active} /> },
          {
            header: t('common.actions'),
            cell: (g) => (
              <AccountActions
                account={g}
                busy={change.submitting}
                onToggleActive={toggleActive}
                onSetPassword={() => setResetting(g)}
                onDelete={handleDelete}
              />
            ),
          },
        ]}
      />
      <Pagination meta={guardians.meta} onPageChange={setPage} />
    </section>
  )
}
