import { type FormEvent, useEffect, useRef, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { MainAdmin } from '../../types/access'
import { useAuth } from '../auth/AuthContext'
import { PasswordReset } from '../people/PasswordReset'

const emptyForm = { name: '', email: '', password: '', reason: '', current_password: '' }
const rowButton = 'rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100'

/**
 * /admin/main-admins: Main Admin only. Add another one, and deactivate or help
 * one who is locked out. Never one's own account, so one always remains; the
 * API checks all of it, and asks for one's own password each time.
 */
export function MainAdminsPage() {
  const { t } = useI18n()
  const { user } = useAuth()
  const admins = useCollection<MainAdmin>('/main-admins')
  const save = useApiAction()
  const [form, setForm] = useState(emptyForm)
  const [added, setAdded] = useState<string | null>(null)
  const [open, setOpen] = useState<{ what: 'password' | 'active'; admin: MainAdmin } | null>(null)

  const set = (field: keyof typeof emptyForm) => (value: string) => setForm((f) => ({ ...f, [field]: value }))
  const onlyOne = !admins.loading && !admins.error && admins.items.filter((a) => a.is_active).length === 1

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setAdded(null)
    if (await save.run('POST', '/main-admins', form)) {
      setAdded(form.name)
      setForm(emptyForm)
      await admins.reload()
    } else {
      set('current_password')('')
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.mainAdmins')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t('mainAdmins.intro')}</p>
      </div>

      {onlyOne && (
        <p role="note" className="max-w-3xl rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-900">
          {t('mainAdmins.onlyOne')}
        </p>
      )}

      <ErrorBanner message={admins.error} />
      {open?.what === 'password' && (
        <PasswordReset
          key={open.admin.id}
          account={open.admin}
          path={`/main-admins/${open.admin.id}/password-reset`}
          askOwnPassword
          onClose={() => setOpen(null)}
        />
      )}
      {open?.what === 'active' && (
        <ChangeActive key={open.admin.id} admin={open.admin} onClose={() => setOpen(null)} onChanged={admins.reload} />
      )}
      <DataTable
        rows={admins.items}
        loading={admins.loading}
        rowKey={(a) => a.id}
        emptyMessage="—"
        columns={[
          { header: t('common.name'), cell: (a) => (a.id === user?.id ? t('mainAdmins.you', { name: a.name }) : a.name) },
          { header: t('common.email'), cell: (a) => a.email },
          { header: t('common.status'), cell: (a) => <StatusBadge active={a.is_active} /> },
          {
            header: t('common.actions'),
            cell: (a) =>
              a.id === user?.id ? (
                <span className="text-sm text-neutral-600">{t('mainAdmins.ownHint')}</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {a.is_active && (
                    <button
                      type="button"
                      onClick={() => setOpen({ what: 'password', admin: a })}
                      aria-label={t('passwordReset.openAria', { name: a.name })}
                      className={rowButton}
                    >
                      {t('passwordReset.open')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen({ what: 'active', admin: a })}
                    aria-label={t(a.is_active ? 'common.deactivateAria' : 'common.reactivateAria', { name: a.name })}
                    className={rowButton}
                  >
                    {t(a.is_active ? 'common.deactivate' : 'common.reactivate')}
                  </button>
                </div>
              ),
          },
        ]}
      />

      <form onSubmit={handleSubmit} className="max-w-3xl space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">{t('mainAdmins.add')}</h2>
          <p className="mt-1 text-sm text-neutral-600">{t('mainAdmins.addHint')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t('common.name')} required value={form.name} onChange={(e) => set('name')(e.target.value)} errors={save.fieldErrors.name} />
          <TextField
            label={t('common.email')}
            type="email"
            required
            autoComplete="off"
            value={form.email}
            onChange={(e) => set('email')(e.target.value)}
            errors={save.fieldErrors.email}
          />
          <TextField
            label={t('common.firstPassword')}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => set('password')(e.target.value)}
            errors={save.fieldErrors.password}
          />
          <TextField
            label={t('common.reason')}
            required
            maxLength={500}
            placeholder={t('mainAdmins.reasonHint')}
            value={form.reason}
            onChange={(e) => set('reason')(e.target.value)}
            errors={save.fieldErrors.reason}
          />
          <TextField
            label={t('mainAdmins.ownPassword')}
            type="password"
            required
            autoComplete="current-password"
            value={form.current_password}
            onChange={(e) => set('current_password')(e.target.value)}
            errors={save.fieldErrors.current_password}
          />
        </div>
        <p className="text-sm text-neutral-600">{t('common.firstPasswordHint')}</p>
        <ErrorBanner message={save.error} />
        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('mainAdmins.add')}
          </PrimaryButton>
          {added && (
            <span role="status" className="text-sm text-primary-800">
              {t('mainAdmins.added', { name: added })}
            </span>
          )}
        </div>
      </form>
    </section>
  )
}

/** Deactivate or reactivate another Main Admin, with a reason and one's own password. */
function ChangeActive({ admin, onClose, onChanged }: { admin: MainAdmin; onClose: () => void; onChanged: () => Promise<void> }) {
  const { t } = useI18n()
  const action = useApiAction()
  const heading = useRef<HTMLHeadingElement>(null)
  const [reason, setReason] = useState('')
  const [ownPassword, setOwnPassword] = useState('')

  useEffect(() => heading.current?.focus(), [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const body = { is_active: !admin.is_active, reason, current_password: ownPassword }
    if (await action.run('PATCH', `/main-admins/${admin.id}`, body)) {
      onClose()
      await onChanged()
    } else {
      setOwnPassword('')
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="change-active"
      className="max-w-2xl space-y-4 rounded-lg border border-primary-200 bg-white p-5"
    >
      <div>
        <h2 id="change-active" ref={heading} tabIndex={-1} className="text-lg font-semibold text-neutral-900 focus:outline-none">
          {t(admin.is_active ? 'common.deactivateAria' : 'common.reactivateAria', { name: admin.name })}
        </h2>
        <p className="mt-1 text-sm text-neutral-700">{t(admin.is_active ? 'mainAdmins.deactivateText' : 'mainAdmins.reactivateText', { name: admin.name })}</p>
      </div>
      <TextField
        label={t('common.reason')}
        required
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        errors={action.fieldErrors.reason}
      />
      <TextField
        label={t('mainAdmins.ownPassword')}
        type="password"
        required
        autoComplete="current-password"
        value={ownPassword}
        onChange={(e) => setOwnPassword(e.target.value)}
        errors={action.fieldErrors.current_password}
      />
      <ErrorBanner message={action.error} />
      <div className="flex flex-wrap items-center gap-3">
        {admin.is_active ? (
          <DangerButton type="submit" disabled={action.submitting}>
            {t('subAdmin.deactivate')}
          </DangerButton>
        ) : (
          <PrimaryButton type="submit" disabled={action.submitting}>
            {t('subAdmin.reactivate')}
          </PrimaryButton>
        )}
        <button type="button" onClick={onClose} className={rowButton}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
