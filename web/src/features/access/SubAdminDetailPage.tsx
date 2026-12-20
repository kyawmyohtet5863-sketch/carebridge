import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import { codeLabel, interpolate } from '../../i18n/labels'
import type { Section } from '../../types/academic'
import type { AccessGrant, CapabilityInfo, SubAdmin } from '../../types/access'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { PasswordReset } from '../people/PasswordReset'
import { scopeLabel } from './scopeLabel'

const emptyGrant = { capability: '', section_id: '', expires_on: '', reason: '' }

/**
 * /admin/sub-admins/:id: give and remove access, with a reason each time.
 * Shows the effective access before saving (planning report v1.1, section 6).
 */
export function SubAdminDetailPage() {
  const { t, formatDate } = useI18n()
  const { subAdminId = '' } = useParams()
  const subAdmins = useCollection<SubAdmin>('/sub-admins')
  const history = useCollection<AccessGrant>(`/sub-admins/${subAdminId}/grants`)
  const capabilities = useCollection<CapabilityInfo>('/access/capabilities')
  const sections = useCollection<Section>('/sections')

  const grantAction = useApiAction()
  const revokeAction = useApiAction()
  const accountAction = useApiAction()
  const [form, setForm] = useState(emptyGrant)
  const [resetting, setResetting] = useState(false)
  const [revoking, setRevoking] = useState<{ id: number; reason: string } | null>(null)

  const subAdmin = subAdmins.items.find((s) => s.id === subAdminId)
  const chosen = capabilities.items.find((c) => c.value === form.capability)
  const active = history.items.filter((g) => g.active)
  const past = history.items.filter((g) => !g.active)

  const capabilityName = (value: string, fallback: string) => codeLabel(t, 'capability.', value, fallback)
  const grantName = (g: AccessGrant) => capabilityName(g.capability, g.capability_label)

  async function reload() {
    await Promise.all([subAdmins.reload(), history.reload()])
  }

  async function handleGrant(event: FormEvent) {
    event.preventDefault()
    const body = {
      capability: form.capability,
      section_id: form.section_id && !chosen?.school_wide_only ? Number(form.section_id) : null,
      // Access lasts until the end of the chosen day.
      expires_at: form.expires_on ? `${form.expires_on} 23:59:59` : null,
      reason: form.reason,
    }
    if (await grantAction.run('POST', `/sub-admins/${subAdminId}/grants`, body)) {
      setForm(emptyGrant)
      await reload()
    }
  }

  async function handleRevoke(event: FormEvent) {
    event.preventDefault()
    if (!revoking) return
    if (await revokeAction.run('POST', `/access-grants/${revoking.id}/revoke`, { reason: revoking.reason })) {
      setRevoking(null)
      await reload()
    }
  }

  async function toggleActive() {
    if (!subAdmin) return
    if (subAdmin.is_active && !window.confirm(t('subAdmin.deactivateConfirm', { name: subAdmin.name }))) return
    if (await accountAction.run('PATCH', `/sub-admins/${subAdminId}`, { is_active: !subAdmin.is_active })) await reload()
  }

  if (subAdmins.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!subAdmin) return <ErrorBanner message={subAdmins.error ?? t('subAdmin.notFound')} />

  const chosenSection = chosen?.school_wide_only ? undefined : sections.items.find((s) => String(s.id) === form.section_id)
  const scopeText = chosenSection ? sectionLabel(chosenSection) : t('subAdmin.wholeSchool')
  const chosenName = chosen ? capabilityName(chosen.value, chosen.label) : ''

  return (
    <section className="space-y-8">
      <div>
        <Link to="/admin/sub-admins" className="text-sm text-primary-700 hover:underline">
          {t('subAdmin.back')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-neutral-900">{subAdmin.name}</h1>
          <StatusBadge active={subAdmin.is_active} />
        </div>
        <p className="text-neutral-600">{subAdmin.email}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={toggleActive}
            disabled={accountAction.submitting}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
          >
            {t(subAdmin.is_active ? 'subAdmin.deactivate' : 'subAdmin.reactivate')}
          </button>
          {subAdmin.is_active && (
            <button
              type="button"
              onClick={() => setResetting(true)}
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              {t('passwordReset.open')}
            </button>
          )}
        </div>
        <ErrorBanner message={accountAction.error} />
      </div>
      {resetting && <PasswordReset key={subAdmin.id} account={subAdmin} onClose={() => setResetting(false)} />}

      <div className="space-y-3">
        <h2 className="text-lg font-medium text-neutral-900">{t('subAdmins.currentAccess')}</h2>
        {active.length === 0 ? (
          <p className="text-neutral-600">{t('subAdmin.noAccess')}</p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {active.map((g) => (
              <li key={g.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-neutral-900">
                      {grantName(g)} · {scopeLabel(g, t)}
                    </p>
                    <p className="text-sm text-neutral-600">
                      {t('subAdmin.given', { name: g.granted_by ?? '', date: formatDate(g.granted_at) })}
                      {g.expires_at ? t('subAdmin.until', { date: formatDate(g.expires_at) }) : ''}
                      {t('subAdmin.reason', { reason: g.reason })}
                    </p>
                  </div>
                  {revoking?.id !== g.id && (
                    <button
                      type="button"
                      onClick={() => setRevoking({ id: g.id, reason: '' })}
                      aria-label={t('subAdmin.removeAria', { capability: grantName(g), scope: scopeLabel(g, t) })}
                      className="rounded-md border border-danger-300 px-3 py-1.5 text-sm font-medium text-danger-700 hover:bg-danger-50"
                    >
                      {t('common.remove')}
                    </button>
                  )}
                </div>
                {revoking?.id === g.id && (
                  <form onSubmit={handleRevoke} className="flex flex-wrap items-end gap-3">
                    <div className="min-w-64 flex-1">
                      <TextField
                        label={t('subAdmin.revokeQuestion')}
                        required
                        value={revoking.reason}
                        onChange={(e) => setRevoking({ id: g.id, reason: e.target.value })}
                        errors={revokeAction.fieldErrors.reason}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={revokeAction.submitting}
                      className="rounded-md border border-danger-300 px-3 py-2 text-sm font-medium text-danger-800 hover:bg-danger-50 disabled:opacity-60"
                    >
                      {t('subAdmin.removeAccess')}
                    </button>
                    <button type="button" onClick={() => setRevoking(null)} className="px-2 py-2 text-sm text-neutral-600">
                      {t('common.cancel')}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <ErrorBanner message={revokeAction.error ?? history.error} />
      </div>

      <form onSubmit={handleGrant} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-lg font-medium text-neutral-900">{t('subAdmin.give')}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label={t('subAdmin.access')}
            required
            value={form.capability}
            onChange={(e) => setForm({ ...form, capability: e.target.value })}
            errors={grantAction.fieldErrors.capability}
          >
            <option value="">{t('common.select')}</option>
            {capabilities.items.map((c) => (
              <option key={c.value} value={c.value}>
                {capabilityName(c.value, c.label)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('subAdmin.where')}
            value={chosen?.school_wide_only ? '' : form.section_id}
            disabled={chosen?.school_wide_only}
            onChange={(e) => setForm({ ...form, section_id: e.target.value })}
            errors={grantAction.fieldErrors.section_id}
          >
            <option value="">{t('common.wholeSchool')}</option>
            {sections.items.map((s) => (
              <option key={s.id} value={s.id}>
                {sectionLabel(s)}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('common.endsAfter')}
            type="date"
            value={form.expires_on}
            onChange={(e) => setForm({ ...form, expires_on: e.target.value })}
            errors={grantAction.fieldErrors.expires_at}
          />
        </div>
        <TextField
          label={t('common.reason')}
          required
          placeholder={t('subAdmin.reasonHint')}
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
          errors={grantAction.fieldErrors.reason}
        />

        {chosen && (
          <div role="note" className="rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-sm text-primary-900">
            <p className="font-medium">{t('subAdmin.preview.title')}</p>
            <p>
              {interpolate(t('subAdmin.preview.text'), {
                name: subAdmin.name,
                action: <strong>{chosenName.toLowerCase()}</strong>,
                scope: scopeText,
                until: form.expires_on
                  ? t('subAdmin.preview.untilDate', { date: form.expires_on })
                  : t('subAdmin.preview.untilRemoved'),
                description: codeLabel(t, 'capability.', `${chosen.value}.description`, chosen.description),
              })}
            </p>
            <p className="mt-1">
              {t('subAdmin.preview.after', {
                list: [
                  ...active.map((g) => t('subAdmin.preview.item', { capability: grantName(g), scope: scopeLabel(g, t) })),
                  t('subAdmin.preview.item', { capability: chosenName, scope: scopeText }),
                ].join(t('subAdmin.preview.separator')),
              })}
            </p>
          </div>
        )}

        <ErrorBanner message={grantAction.error ?? capabilities.error} />
        <PrimaryButton type="submit" disabled={grantAction.submitting}>
          {t('subAdmin.give')}
        </PrimaryButton>
      </form>

      {past.length > 0 && (
        <div className="space-y-2 text-sm text-neutral-600">
          <h2 className="font-semibold text-neutral-900">{t('subAdmin.past')}</h2>
          <ul className="space-y-1">
            {past.map((g) => (
              <li key={g.id}>
                {grantName(g)} · {scopeLabel(g, t)}
                {t('subAdmin.pastGiven', { date: formatDate(g.granted_at), name: g.granted_by ?? '' })}
                {g.revoked_at
                  ? t('subAdmin.pastRemoved', {
                      date: formatDate(g.revoked_at),
                      name: g.revoked_by ?? '',
                      reason: g.revoke_reason ?? '',
                    })
                  : t('subAdmin.pastEnded', { date: g.expires_at ? formatDate(g.expires_at) : '' })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
