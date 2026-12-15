import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useParams } from 'react-router'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import { codeLabel } from '../../i18n/labels'
import { type LinkRequest, type LinkStudent, verificationMethods } from '../../types/links'
import { sectionLabel } from '../academic-structure/sectionLabel'

const emptyApproval = { verification_method: '', evidence_note: '', reason: '', expires_on: '' }

/**
 * /admin/link-requests/:id: compare what the family says with the school's
 * record, then approve with how it was checked and why, or reject with a
 * reason the family does not see.
 */
export function LinkRequestDetailPage() {
  const { t } = useI18n()
  const { requestId = '' } = useParams()
  const request = useResource<LinkRequest>(`/link-requests/${requestId}`)

  if (request.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!request.data) {
    return (
      <section className="space-y-4">
        <ErrorBanner message={request.status === 404 ? t('linkRequest.notFound') : request.error} />
        <Link to="/admin/link-requests" className="text-primary-700 underline">
          {t('linkRequest.backToList')}
        </Link>
      </section>
    )
  }

  return <RequestReview request={request.data} onDecided={request.reload} />
}

function RequestReview({ request, onDecided }: { request: LinkRequest; onDecided: () => Promise<void> }) {
  const { t, formatDate } = useI18n()
  const approve = useApiAction()
  const reject = useApiAction()
  const lookup = useApiAction()
  const [approval, setApproval] = useState({ ...emptyApproval, relationship: request.claim.relationship })
  const [rejectReason, setRejectReason] = useState('')
  const [lookupNumber, setLookupNumber] = useState('')
  const [chosen, setChosen] = useState<LinkStudent | null>(null)

  const student = chosen ?? request.student
  const pending = request.status === 'pending'
  const method = verificationMethods.find((m) => m === approval.verification_method)

  async function handleLookup(event: FormEvent) {
    event.preventDefault()
    const found = await lookup.run<{ data: LinkStudent }>(
      'GET',
      `/link-requests/${request.id}/lookup?student_number=${encodeURIComponent(lookupNumber)}`,
    )
    if (found) setChosen(found.data.data)
  }

  async function handleApprove(event: FormEvent) {
    event.preventDefault()
    const body = {
      student_id: chosen?.id ?? null,
      verification_method: approval.verification_method,
      evidence_note: approval.evidence_note || null,
      reason: approval.reason,
      relationship: approval.relationship || null,
      // The link lasts until the end of the chosen day.
      expires_at: approval.expires_on ? `${approval.expires_on} 23:59:59` : null,
    }
    if (await approve.run('POST', `/link-requests/${request.id}/approve`, body)) await onDecided()
  }

  async function handleReject(event: FormEvent) {
    event.preventDefault()
    if (await reject.run('POST', `/link-requests/${request.id}/reject`, { reason: rejectReason })) await onDecided()
  }

  return (
    <section className="space-y-8">
      <div>
        <Link to="/admin/link-requests" className="text-sm text-primary-700 hover:underline">
          {t('linkRequest.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('linkRequest.title', { guardian: request.guardian.name, student: request.claim.student_name })}
        </h1>
        <p className="mt-1 text-neutral-600">
          {t('linkRequest.sent', { date: formatDate(request.submitted_at) })} · {request.guardian.email}
          {request.guardian.phone && ` · ${request.guardian.phone}`}
          {!request.guardian.is_active && ` · ${t('linkRequest.deactivated')}`}
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('linkRequest.caption')}</caption>
          <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium" />
              <th scope="col" className="px-4 py-2 font-medium">
                {t('linkRequest.familySays')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('linkRequest.schoolRecord')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            <Row
              label={t('common.studentNumber')}
              claim={request.claim.student_number}
              record={student?.student_number ?? t('linkRequest.noMatch')}
            />
            <Row
              label={t('common.name')}
              claim={request.claim.student_name}
              record={student?.name ?? '—'}
              differs={!chosen && request.checks.name_matches === false}
            />
            <Row
              label={t('common.dateOfBirth')}
              claim={request.claim.date_of_birth ?? t('linkRequest.notGiven')}
              record={student?.date_of_birth ?? '—'}
              differs={!chosen && request.checks.date_of_birth_matches === false}
            />
            <Row label={t('common.class')} claim="—" record={student?.section ? sectionLabel(student.section) : '—'} />
            <Row label={t('common.relationship')} claim={request.claim.relationship} record="—" />
          </tbody>
        </table>
      </div>
      {request.claim.note && (
        <p className="text-neutral-700">
          <span className="font-medium">{t('linkRequest.note')}</span> {request.claim.note}
        </p>
      )}
      <p className="text-sm text-neutral-600">{t('linkRequest.notProof')}</p>

      {request.decision && <Decision request={request} />}
      {!pending && !request.decision && <p className="text-neutral-600">{t('linkRequest.withdrawn')}</p>}

      {pending && (
        <>
          <form onSubmit={handleLookup} className="flex flex-wrap items-end gap-3">
            <div className="min-w-56">
              <TextField
                label={t(request.student ? 'linkRequest.lookupWrong' : 'linkRequest.lookupFind')}
                value={lookupNumber}
                onChange={(e) => setLookupNumber(e.target.value)}
                errors={lookup.fieldErrors.student_number}
              />
            </div>
            <button
              type="submit"
              disabled={lookup.submitting || !lookupNumber}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
            >
              {t('linkRequest.find')}
            </button>
            {chosen && (
              <button type="button" onClick={() => setChosen(null)} className="px-2 py-2 text-sm text-neutral-600">
                {t('linkRequest.useOriginal')}
              </button>
            )}
            <div className="w-full">
              <ErrorBanner message={lookup.error} />
            </div>
          </form>

          <form onSubmit={handleApprove} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="text-lg font-medium text-neutral-900">{t('linkRequest.approve')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label={t('links.howChecked')}
                required
                value={approval.verification_method}
                onChange={(e) => setApproval({ ...approval, verification_method: e.target.value })}
                errors={approve.fieldErrors.verification_method}
              >
                <option value="">{t('common.select')}</option>
                {verificationMethods.map((m) => (
                  <option key={m} value={m}>
                    {t(`verification.${m}`)}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={t('common.relationship')}
                value={approval.relationship}
                onChange={(e) => setApproval({ ...approval, relationship: e.target.value })}
                errors={approve.fieldErrors.relationship}
              />
              <TextField
                label={t('linkRequest.evidence')}
                placeholder={t('linkRequest.evidenceHint')}
                value={approval.evidence_note}
                onChange={(e) => setApproval({ ...approval, evidence_note: e.target.value })}
                errors={approve.fieldErrors.evidence_note}
              />
              <TextField
                label={t('common.endsAfter')}
                type="date"
                value={approval.expires_on}
                onChange={(e) => setApproval({ ...approval, expires_on: e.target.value })}
                errors={approve.fieldErrors.expires_at}
              />
            </div>
            <TextField
              label={t('linkRequest.approveReason')}
              required
              value={approval.reason}
              onChange={(e) => setApproval({ ...approval, reason: e.target.value })}
              errors={approve.fieldErrors.reason}
            />
            {student ? (
              <p role="note" className="rounded-md bg-primary-50 p-3 text-sm text-primary-900">
                {t('linkRequest.preview', {
                  guardian: request.guardian.name,
                  student: student.name,
                  section: student.section
                    ? t('linkRequest.preview.section', { section: sectionLabel(student.section) })
                    : '',
                  until: approval.expires_on
                    ? t('linkRequest.preview.untilDate', { date: approval.expires_on })
                    : t('linkRequest.preview.untilRemoved'),
                  method: method
                    ? t('linkRequest.preview.method', { method: t(`verification.${method}`).toLowerCase() })
                    : t('linkRequest.preview.noMethod'),
                })}
              </p>
            ) : (
              <p role="note" className="rounded-md bg-warning-50 p-3 text-sm text-warning-900">
                {t('linkRequest.noStudent')}
              </p>
            )}
            <ErrorBanner message={approve.error ?? approve.fieldErrors.student_id?.[0] ?? null} />
            <PrimaryButton type="submit" disabled={approve.submitting || !student}>
              {t('linkRequest.approveButton')}
            </PrimaryButton>
          </form>

          <form onSubmit={handleReject} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="text-lg font-medium text-neutral-900">{t('linkRequest.reject')}</h2>
            <TextField
              label={t('linkRequest.rejectReason')}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              errors={reject.fieldErrors.reason}
            />
            <p className="text-sm text-neutral-600">{t('linkRequest.rejectHint')}</p>
            <ErrorBanner message={reject.error} />
            <DangerButton type="submit" disabled={reject.submitting}>
              {t('linkRequest.rejectButton')}
            </DangerButton>
          </form>
        </>
      )}
    </section>
  )
}

function Row({ label, claim, record, differs }: { label: string; claim: ReactNode; record: ReactNode; differs?: boolean }) {
  const { t } = useI18n()
  return (
    <tr>
      <th scope="row" className="px-4 py-2 font-medium text-neutral-700">
        {label}
      </th>
      <td className="px-4 py-2 text-neutral-800">{claim}</td>
      <td className={`px-4 py-2 ${differs ? 'font-medium text-warning-800' : 'text-neutral-800'}`}>
        {record}
        {differs && t('linkRequest.differs')}
      </td>
    </tr>
  )
}

function Decision({ request }: { request: LinkRequest }) {
  const { t, formatDate } = useI18n()
  const d = request.decision!
  const approved = request.status === 'approved'
  const vars = { name: d.by ?? '', date: d.at ? formatDate(d.at) : '—' }
  const methodLabel = codeLabel(t, 'verification.', d.verification_method, d.verification_method_label)
  return (
    <div className={`rounded-lg border p-4 ${approved ? 'border-primary-200 bg-primary-50' : 'border-neutral-200 bg-neutral-50'}`}>
      <h2 className="font-medium text-neutral-900">
        {t(approved ? 'linkRequest.approvedBy' : 'linkRequest.rejectedBy', vars)}
      </h2>
      {methodLabel && <p className="text-sm text-neutral-700">{t('linkRequest.checkedBy', { method: methodLabel })}</p>}
      {d.evidence_note && <p className="text-sm text-neutral-700">{t('linkRequest.evidenceText', { note: d.evidence_note })}</p>}
      <p className="text-sm text-neutral-700">{t('linkRequest.reasonText', { reason: d.reason ?? '' })}</p>
    </div>
  )
}
