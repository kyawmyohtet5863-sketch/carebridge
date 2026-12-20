import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import { codeLabel, interpolate } from '../../i18n/labels'
import type { Section } from '../../types/academic'
import { type GuardianLink, verificationMethods } from '../../types/links'
import type { Guardian, Student } from '../../types/people'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAccess } from '../auth/useAccess'

/**
 * One student: status, section, and the guardian links that decide which
 * parents can see this student's reports.
 */
export function StudentDetailPage() {
  const { t } = useI18n()
  const { studentId = '' } = useParams()
  const navigate = useNavigate()
  const student = useResource<Student>(`/students/${studentId}`)
  const sections = useCollection<Section>('/sections')
  const access = useAccess()

  const update = useApiAction()
  const remove = useApiAction()

  if (student.loading) return <p role="status">{t('common.loading')}</p>
  if (!student.data) {
    return (
      <section className="space-y-4">
        <ErrorBanner message={student.status === 404 ? t('student.notFound') : student.error} />
        <Link to="/admin/students" className="text-primary-700 underline">
          {t('student.backToList')}
        </Link>
      </section>
    )
  }

  const current = student.data
  // A Sub-admin may only move the student between sections they hold.
  const movableTo = access.sectionsFor(sections.items, 'students.manage')

  async function patch(body: Record<string, unknown>) {
    if (await update.run('PATCH', `/students/${current.id}`, body)) await student.reload()
  }

  async function handleDelete() {
    if (!window.confirm(t('student.deleteConfirm', { name: current.name }))) return
    if (await remove.run('DELETE', `/students/${current.id}`)) navigate('/admin/students', { replace: true })
  }

  return (
    <section className="space-y-8">
      <div>
        <Link to="/admin/students" className="text-sm text-primary-700 hover:underline">
          {t('student.back')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-neutral-900">{current.name}</h1>
          <StatusBadge active={current.is_active} />
        </div>
        <p className="mt-1 text-neutral-600">
          <span className="font-mono">{current.student_number}</span>
          {current.date_of_birth && <> · {t('student.born', { date: current.date_of_birth })}</>}
        </p>
      </div>

      <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-medium text-neutral-900">{t('student.enrollment')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t('common.section')}
            value={current.section?.id ?? ''}
            onChange={(e) => e.target.value && patch({ section_id: Number(e.target.value) })}
            errors={update.fieldErrors.section_id}
            disabled={update.submitting}
          >
            {!current.section && <option value="">{t('common.notEnrolled')}</option>}
            {movableTo.map((s) => (
              <option key={s.id} value={s.id}>
                {sectionLabel(s)}
              </option>
            ))}
          </SelectField>
          <div className="flex items-end gap-3">
            <button
              type="button"
              onClick={() => patch({ is_active: !current.is_active })}
              disabled={update.submitting}
              className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
            >
              {t(current.is_active ? 'common.deactivate' : 'common.reactivate')}
            </button>
            <DangerButton onClick={handleDelete} disabled={remove.submitting}>
              {t('student.delete')}
            </DangerButton>
          </div>
        </div>
        <ErrorBanner message={update.error ?? remove.error} />
      </div>

      {/* Guardian links decide what families can see. */}
      {access.can('guardian_links.verify', current.section?.id) && (
        <GuardianLinks student={current} canLinkDirectly={access.isMainAdmin} onChanged={student.reload} />
      )}
    </section>
  )
}

/**
 * Current and past guardian links for one student. Needs guardian_links.verify
 * for the student's section (the API checks it too). Linking directly needs
 * the guardian list, which only the Main Admin can read; everyone else links
 * through family requests (/admin/link-requests).
 */
function GuardianLinks({
  student,
  canLinkDirectly,
  onChanged,
}: {
  student: Student
  canLinkDirectly: boolean
  onChanged: () => Promise<void>
}) {
  const { t, formatDate } = useI18n()
  const links = useCollection<GuardianLink>(`/students/${student.id}/guardian-links`)
  const revoke = useApiAction()
  const [revoking, setRevoking] = useState<{ guardianId: string; reason: string } | null>(null)

  const current = links.items.filter((l) => l.state === 'active')
  const past = links.items.filter((l) => l.state !== 'active')

  async function reload() {
    await Promise.all([links.reload(), onChanged()])
  }

  async function handleRevoke(event: FormEvent) {
    event.preventDefault()
    if (!revoking) return
    const path = `/students/${student.id}/guardians/${revoking.guardianId}/revoke`
    if (await revoke.run('POST', path, { reason: revoking.reason })) {
      setRevoking(null)
      await reload()
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-medium text-neutral-900">{t('links.title')}</h2>
      <p className="text-sm text-neutral-600">{t('links.intro')}</p>

      <ErrorBanner message={links.error ?? revoke.error} />
      {links.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : current.length === 0 ? (
        <p className="text-neutral-600">{t('links.none')}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
          {current.map((l) => (
            <li key={l.id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-neutral-900">
                    {l.guardian.name}
                    {l.relationship && <span className="font-normal text-neutral-600"> · {l.relationship}</span>}
                  </p>
                  <p className="text-sm text-neutral-600">
                    {l.guardian.email}
                    {l.guardian.phone && ` · ${l.guardian.phone}`}
                  </p>
                  <p className="text-sm text-neutral-600">
                    {codeLabel(t, 'verification.', l.verification_method, l.verification_method_label)}
                    {l.verified_by && t('links.verifiedBy', { name: l.verified_by })}
                    {l.verified_at && t('links.on', { date: formatDate(l.verified_at) })}
                    {l.expires_at && t('links.ends', { date: formatDate(l.expires_at) })}
                  </p>
                </div>
                {revoking?.guardianId !== l.guardian.id && (
                  <button
                    type="button"
                    onClick={() => setRevoking({ guardianId: l.guardian.id, reason: '' })}
                    aria-label={t('links.removeAria', { name: l.guardian.name })}
                    className="rounded-md border border-danger-300 px-3 py-1.5 text-sm font-medium text-danger-700 hover:bg-danger-50"
                  >
                    {t('common.remove')}
                  </button>
                )}
              </div>
              {revoking?.guardianId === l.guardian.id && (
                <form onSubmit={handleRevoke} className="flex flex-wrap items-end gap-3">
                  <div className="min-w-64 flex-1">
                    <TextField
                      label={t('links.revokeQuestion', { guardian: l.guardian.name, student: student.name })}
                      required
                      value={revoking.reason}
                      onChange={(e) => setRevoking({ guardianId: l.guardian.id, reason: e.target.value })}
                      errors={revoke.fieldErrors.reason}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={revoke.submitting}
                    className="rounded-md border border-danger-300 px-3 py-2 text-sm font-medium text-danger-800 hover:bg-danger-50 disabled:opacity-60"
                  >
                    {t('links.removeGuardian')}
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

      {past.length > 0 && (
        <details className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
          <summary className="w-fit cursor-pointer py-2 text-sm font-medium text-neutral-700">
            {t('links.past', { count: past.length })}
          </summary>
          <ul className="mt-2 space-y-2 text-sm text-neutral-600">
            {past.map((l) => (
              <li key={l.id}>
                {l.guardian.name}
                {l.relationship && ` (${l.relationship})`}:{' '}
                {l.state === 'revoked'
                  ? t('links.removedBy', { name: l.revoked_by ?? t('links.unknown') }) +
                    (l.revoked_at ? t('links.on', { date: formatDate(l.revoked_at) }) : '') +
                    t('links.reasonSuffix', { reason: l.revoke_reason ?? '' })
                  : t('links.expired') + (l.expires_at ? t('links.on', { date: formatDate(l.expires_at) }) : '')}
              </li>
            ))}
          </ul>
        </details>
      )}

      {canLinkDirectly ? (
        <DirectLinkForm student={student} linked={current} onLinked={reload} />
      ) : (
        <p className="text-sm text-neutral-600">
          {interpolate(t('links.viaRequests'), {
            link: (
              <Link to="/admin/link-requests" className="text-primary-700 underline">
                {t('nav.linkRequests')}
              </Link>
            ),
          })}
        </p>
      )}
    </div>
  )
}

/** Main Admin: link an existing guardian account directly, still with how it was checked and why. */
function DirectLinkForm({ student, linked, onLinked }: { student: Student; linked: GuardianLink[]; onLinked: () => Promise<void> }) {
  const { t } = useI18n()
  // Prototype: loads up to 100 guardians for the picker. Replace with a search box as the school grows.
  const guardians = useCollection<Guardian>('/guardians?per_page=100')
  const link = useApiAction()
  const empty = { guardian_id: '', relationship: '', verification_method: '', reason: '' }
  const [form, setForm] = useState(empty)

  const linkable = guardians.items.filter((g) => !linked.some((l) => l.guardian.id === g.id))

  async function handleLink(event: FormEvent) {
    event.preventDefault()
    const body = {
      guardian_id: form.guardian_id,
      relationship: form.relationship || null,
      verification_method: form.verification_method,
      reason: form.reason,
    }
    if (await link.run('POST', `/students/${student.id}/guardians`, body)) {
      setForm(empty)
      await onLinked()
    }
  }

  return (
    <form onSubmit={handleLink} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
      <h3 className="font-medium text-neutral-900">{t('links.direct')}</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={t('links.guardian')}
          required
          value={form.guardian_id}
          onChange={(e) => setForm({ ...form, guardian_id: e.target.value })}
          errors={link.fieldErrors.guardian_id}
        >
          <option value="">{t('common.select')}</option>
          {linkable.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.email})
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('common.relationship')}
          placeholder={t('links.relationshipHint')}
          value={form.relationship}
          onChange={(e) => setForm({ ...form, relationship: e.target.value })}
          errors={link.fieldErrors.relationship}
        />
        <SelectField
          label={t('links.howChecked')}
          required
          value={form.verification_method}
          onChange={(e) => setForm({ ...form, verification_method: e.target.value })}
          errors={link.fieldErrors.verification_method}
        >
          <option value="">{t('common.select')}</option>
          {verificationMethods.map((m) => (
            <option key={m} value={m}>
              {t(`verification.${m}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField
        label={t('common.reason')}
        required
        value={form.reason}
        onChange={(e) => setForm({ ...form, reason: e.target.value })}
        errors={link.fieldErrors.reason}
      />
      <ErrorBanner message={link.error ?? guardians.error} />
      <PrimaryButton type="submit" disabled={link.submitting}>
        {t('links.link')}
      </PrimaryButton>
    </form>
  )
}
