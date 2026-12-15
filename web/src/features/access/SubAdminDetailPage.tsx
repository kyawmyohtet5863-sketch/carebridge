import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { Section } from '../../types/academic'
import type { AccessGrant, CapabilityInfo, SubAdmin } from '../../types/access'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { formatDate, scopeLabel } from './scopeLabel'

const emptyGrant = { capability: '', section_id: '', expires_on: '', reason: '' }

/**
 * /admin/sub-admins/:id: give and remove access, with a reason each time.
 * Shows the effective access before saving (planning report v1.1, section 6).
 */
export function SubAdminDetailPage() {
  const { subAdminId = '' } = useParams()
  const subAdmins = useCollection<SubAdmin>('/sub-admins')
  const history = useCollection<AccessGrant>(`/sub-admins/${subAdminId}/grants`)
  const capabilities = useCollection<CapabilityInfo>('/access/capabilities')
  const sections = useCollection<Section>('/sections')

  const grantAction = useApiAction()
  const revokeAction = useApiAction()
  const accountAction = useApiAction()
  const [form, setForm] = useState(emptyGrant)
  const [revoking, setRevoking] = useState<{ id: number; reason: string } | null>(null)

  const subAdmin = subAdmins.items.find((s) => s.id === subAdminId)
  const chosen = capabilities.items.find((c) => c.value === form.capability)
  const active = history.items.filter((g) => g.active)
  const past = history.items.filter((g) => !g.active)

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
    if (subAdmin.is_active && !window.confirm(`Deactivate ${subAdmin.name}? They will be signed out everywhere.`)) return
    if (await accountAction.run('PATCH', `/sub-admins/${subAdminId}`, { is_active: !subAdmin.is_active })) await reload()
  }

  if (subAdmins.loading) {
    return (
      <p role="status" className="text-slate-600">
        Loading…
      </p>
    )
  }
  if (!subAdmin) return <ErrorBanner message={subAdmins.error ?? 'Sub-admin not found.'} />

  const chosenSection = chosen?.school_wide_only ? undefined : sections.items.find((s) => String(s.id) === form.section_id)
  const scopeText = chosenSection ? sectionLabel(chosenSection) : 'the whole school'

  return (
    <section className="space-y-8">
      <div>
        <Link to="/admin/sub-admins" className="text-sm text-teal-700 hover:underline">
          ← Sub-admin access
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{subAdmin.name}</h1>
          <StatusBadge active={subAdmin.is_active} />
        </div>
        <p className="text-slate-600">{subAdmin.email}</p>
        <button
          type="button"
          onClick={toggleActive}
          disabled={accountAction.submitting}
          className="mt-3 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
        >
          {subAdmin.is_active ? 'Deactivate account' : 'Reactivate account'}
        </button>
        <ErrorBanner message={accountAction.error} />
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-medium text-slate-900">Current access</h2>
        {active.length === 0 ? (
          <p className="text-slate-600">No access. This Sub-admin cannot see or change anything yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {active.map((g) => (
              <li key={g.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900">
                      {g.capability_label} · {scopeLabel(g)}
                    </p>
                    <p className="text-sm text-slate-600">
                      Given by {g.granted_by} on {formatDate(g.granted_at)}
                      {g.expires_at ? `, until ${formatDate(g.expires_at)}` : ''}. Reason: {g.reason}
                    </p>
                  </div>
                  {revoking?.id !== g.id && (
                    <button
                      type="button"
                      onClick={() => setRevoking({ id: g.id, reason: '' })}
                      aria-label={`Remove ${g.capability_label} for ${scopeLabel(g)}`}
                      className="rounded-md px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {revoking?.id === g.id && (
                  <form onSubmit={handleRevoke} className="flex flex-wrap items-end gap-3">
                    <div className="min-w-64 flex-1">
                      <TextField
                        label="Why is this access being removed?"
                        required
                        value={revoking.reason}
                        onChange={(e) => setRevoking({ id: g.id, reason: e.target.value })}
                        errors={revokeAction.fieldErrors.reason}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={revokeAction.submitting}
                      className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 disabled:opacity-60"
                    >
                      Remove access
                    </button>
                    <button type="button" onClick={() => setRevoking(null)} className="px-2 py-2 text-sm text-slate-600">
                      Cancel
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <ErrorBanner message={revokeAction.error ?? history.error} />
      </div>

      <form onSubmit={handleGrant} className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-medium text-slate-900">Give access</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Access"
            required
            value={form.capability}
            onChange={(e) => setForm({ ...form, capability: e.target.value })}
            errors={grantAction.fieldErrors.capability}
          >
            <option value="">Select…</option>
            {capabilities.items.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Where"
            value={chosen?.school_wide_only ? '' : form.section_id}
            disabled={chosen?.school_wide_only}
            onChange={(e) => setForm({ ...form, section_id: e.target.value })}
            errors={grantAction.fieldErrors.section_id}
          >
            <option value="">Whole school</option>
            {sections.items.map((s) => (
              <option key={s.id} value={s.id}>
                {sectionLabel(s)}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Ends after (optional)"
            type="date"
            value={form.expires_on}
            onChange={(e) => setForm({ ...form, expires_on: e.target.value })}
            errors={grantAction.fieldErrors.expires_at}
          />
        </div>
        <TextField
          label="Reason"
          required
          placeholder="Why is this access needed?"
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
          errors={grantAction.fieldErrors.reason}
        />

        {chosen && (
          <div role="note" className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900">
            <p className="font-medium">Before you save</p>
            <p>
              {subAdmin.name} will be able to <strong>{chosen.label.toLowerCase()}</strong> for {scopeText}
              {form.expires_on ? ` until the end of ${form.expires_on}` : ' until you remove it'}. {chosen.description}
            </p>
            <p className="mt-1">
              Access after saving:{' '}
              {[...active.map((g) => `${g.capability_label} (${scopeLabel(g)})`), `${chosen.label} (${scopeText})`].join('; ')}.
            </p>
          </div>
        )}

        <ErrorBanner message={grantAction.error ?? capabilities.error} />
        <PrimaryButton type="submit" disabled={grantAction.submitting}>
          Give access
        </PrimaryButton>
      </form>

      {past.length > 0 && (
        <div className="space-y-2 text-sm text-slate-600">
          <h2 className="font-semibold text-slate-900">Past access</h2>
          <ul className="space-y-1">
            {past.map((g) => (
              <li key={g.id}>
                {g.capability_label} · {scopeLabel(g)}: given {formatDate(g.granted_at)} by {g.granted_by}
                {g.revoked_at
                  ? `; removed ${formatDate(g.revoked_at)} by ${g.revoked_by} (${g.revoke_reason})`
                  : `; ended ${g.expires_at ? formatDate(g.expires_at) : ''}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
