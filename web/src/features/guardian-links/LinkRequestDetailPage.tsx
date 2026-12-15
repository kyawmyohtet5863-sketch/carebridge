import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useParams } from 'react-router'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { type LinkRequest, type LinkStudent, verificationMethods } from '../../types/links'
import { formatDate } from '../access/scopeLabel'
import { sectionLabel } from '../academic-structure/sectionLabel'

const emptyApproval = { verification_method: '', evidence_note: '', reason: '', expires_on: '' }

/**
 * /admin/link-requests/:id: compare what the family says with the school's
 * record, then approve with how it was checked and why, or reject with a
 * reason the family does not see.
 */
export function LinkRequestDetailPage() {
  const { requestId = '' } = useParams()
  const request = useResource<LinkRequest>(`/link-requests/${requestId}`)

  if (request.loading) {
    return (
      <p role="status" className="text-slate-600">
        Loading…
      </p>
    )
  }
  if (!request.data) {
    return (
      <section className="space-y-4">
        <ErrorBanner message={request.status === 404 ? 'Request not found.' : request.error} />
        <Link to="/admin/link-requests" className="text-teal-700 underline">
          Back to guardian link requests
        </Link>
      </section>
    )
  }

  return <RequestReview request={request.data} onDecided={request.reload} />
}

function RequestReview({ request, onDecided }: { request: LinkRequest; onDecided: () => Promise<void> }) {
  const approve = useApiAction()
  const reject = useApiAction()
  const lookup = useApiAction()
  const [approval, setApproval] = useState({ ...emptyApproval, relationship: request.claim.relationship })
  const [rejectReason, setRejectReason] = useState('')
  const [lookupNumber, setLookupNumber] = useState('')
  const [chosen, setChosen] = useState<LinkStudent | null>(null)

  const student = chosen ?? request.student
  const pending = request.status === 'pending'
  const method = verificationMethods.find((m) => m.value === approval.verification_method)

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
        <Link to="/admin/link-requests" className="text-sm text-teal-700 hover:underline">
          ← Guardian link requests
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          {request.guardian.name} asks to see {request.claim.student_name}
        </h1>
        <p className="mt-1 text-slate-600">
          Sent {formatDate(request.submitted_at)} · {request.guardian.email}
          {request.guardian.phone && ` · ${request.guardian.phone}`}
          {!request.guardian.is_active && ' · Account deactivated'}
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">What the family says compared with the school record</caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium" />
              <th scope="col" className="px-4 py-2 font-medium">
                The family says
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                School record
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <Row label="Student number" claim={request.claim.student_number} record={student?.student_number ?? 'No match'} />
            <Row
              label="Name"
              claim={request.claim.student_name}
              record={student?.name ?? '—'}
              differs={!chosen && request.checks.name_matches === false}
            />
            <Row
              label="Date of birth"
              claim={request.claim.date_of_birth ?? 'Not given'}
              record={student?.date_of_birth ?? '—'}
              differs={!chosen && request.checks.date_of_birth_matches === false}
            />
            <Row label="Class" claim="—" record={student?.section ? sectionLabel(student.section) : '—'} />
            <Row label="Relationship" claim={request.claim.relationship} record="—" />
          </tbody>
        </table>
      </div>
      {request.claim.note && (
        <p className="text-slate-700">
          <span className="font-medium">Their note:</span> {request.claim.note}
        </p>
      )}
      <p className="text-sm text-slate-600">
        Matching details are not proof. Confirm the relationship the way the school normally does, for example with an
        identity check or the enrollment records.
      </p>

      {request.decision && <Decision request={request} />}
      {!pending && !request.decision && <p className="text-slate-600">The family withdrew this request.</p>}

      {pending && (
        <>
          <form onSubmit={handleLookup} className="flex flex-wrap items-end gap-3">
            <div className="min-w-56">
              <TextField
                label={request.student ? 'Wrong child? Find by student number' : 'Find the student by number'}
                value={lookupNumber}
                onChange={(e) => setLookupNumber(e.target.value)}
                errors={lookup.fieldErrors.student_number}
              />
            </div>
            <button
              type="submit"
              disabled={lookup.submitting || !lookupNumber}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              Find
            </button>
            {chosen && (
              <button type="button" onClick={() => setChosen(null)} className="px-2 py-2 text-sm text-slate-600">
                Use the original match
              </button>
            )}
            <div className="w-full">
              <ErrorBanner message={lookup.error} />
            </div>
          </form>

          <form onSubmit={handleApprove} className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-lg font-medium text-slate-900">Approve</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="How did you check?"
                required
                value={approval.verification_method}
                onChange={(e) => setApproval({ ...approval, verification_method: e.target.value })}
                errors={approve.fieldErrors.verification_method}
              >
                <option value="">Select…</option>
                {verificationMethods.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </SelectField>
              <TextField
                label="Relationship"
                value={approval.relationship}
                onChange={(e) => setApproval({ ...approval, relationship: e.target.value })}
                errors={approve.fieldErrors.relationship}
              />
              <TextField
                label="Evidence (only verifiers see this)"
                placeholder="e.g. ID checked against the enrollment form"
                value={approval.evidence_note}
                onChange={(e) => setApproval({ ...approval, evidence_note: e.target.value })}
                errors={approve.fieldErrors.evidence_note}
              />
              <TextField
                label="Ends after (optional)"
                type="date"
                value={approval.expires_on}
                onChange={(e) => setApproval({ ...approval, expires_on: e.target.value })}
                errors={approve.fieldErrors.expires_at}
              />
            </div>
            <TextField
              label="Reason"
              required
              value={approval.reason}
              onChange={(e) => setApproval({ ...approval, reason: e.target.value })}
              errors={approve.fieldErrors.reason}
            />
            {student ? (
              <p role="note" className="rounded-md bg-teal-50 p-3 text-sm text-teal-900">
                Before you approve: {request.guardian.name} will see published reports and attendance for {student.name}
                {student.section ? ` (${sectionLabel(student.section)})` : ''}
                {approval.expires_on ? ` until ${approval.expires_on}` : ' until the link is removed'}
                {method ? `. Checked by: ${method.label.toLowerCase()}.` : '.'}
              </p>
            ) : (
              <p role="note" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                No student matches this request. Find the right student first, or reject it.
              </p>
            )}
            <ErrorBanner message={approve.error ?? approve.fieldErrors.student_id?.[0] ?? null} />
            <PrimaryButton type="submit" disabled={approve.submitting || !student}>
              Approve and link
            </PrimaryButton>
          </form>

          <form onSubmit={handleReject} className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-lg font-medium text-slate-900">Reject</h2>
            <TextField
              label="Reason (the family does not see this)"
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              errors={reject.fieldErrors.reason}
            />
            <p className="text-sm text-slate-600">The family is told the school could not confirm the request and is asked to contact the office.</p>
            <ErrorBanner message={reject.error} />
            <DangerButton type="submit" disabled={reject.submitting}>
              Reject request
            </DangerButton>
          </form>
        </>
      )}
    </section>
  )
}

function Row({ label, claim, record, differs }: { label: string; claim: ReactNode; record: ReactNode; differs?: boolean }) {
  return (
    <tr>
      <th scope="row" className="px-4 py-2 font-medium text-slate-700">
        {label}
      </th>
      <td className="px-4 py-2 text-slate-800">{claim}</td>
      <td className={`px-4 py-2 ${differs ? 'font-medium text-amber-800' : 'text-slate-800'}`}>
        {record}
        {differs && ' (differs)'}
      </td>
    </tr>
  )
}

function Decision({ request }: { request: LinkRequest }) {
  const d = request.decision!
  const approved = request.status === 'approved'
  return (
    <div className={`rounded-lg border p-4 ${approved ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-50'}`}>
      <h2 className="font-medium text-slate-900">
        {approved ? 'Approved' : 'Rejected'} by {d.by} on {d.at ? formatDate(d.at) : '—'}
      </h2>
      {d.verification_method_label && <p className="text-sm text-slate-700">Checked by: {d.verification_method_label}</p>}
      {d.evidence_note && <p className="text-sm text-slate-700">Evidence: {d.evidence_note}</p>}
      <p className="text-sm text-slate-700">Reason: {d.reason}</p>
    </div>
  )
}
