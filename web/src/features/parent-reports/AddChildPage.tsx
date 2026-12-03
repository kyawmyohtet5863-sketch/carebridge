import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import type { LinkRequestStatus, MyLinkRequest } from '../../types/links'
import { formatDate } from '../access/scopeLabel'

const emptyForm = { student_number: '', student_name: '', date_of_birth: '', relationship: '', note: '' }

const statusLabel: Record<LinkRequestStatus, string> = {
  pending: 'Waiting for the school',
  approved: 'Approved',
  rejected: 'Not confirmed',
  withdrawn: 'Withdrawn',
}

const statusClass: Record<LinkRequestStatus, string> = {
  pending: 'bg-amber-50 text-amber-800',
  approved: 'bg-teal-50 text-teal-800',
  rejected: 'bg-slate-100 text-slate-700',
  withdrawn: 'bg-slate-100 text-slate-700',
}

/**
 * /parent/add-child: ask the school to link a child to this account. The
 * request alone shows nothing: the school checks the relationship first
 * (planning report v1.1, section 5).
 */
export function AddChildPage() {
  const requests = useCollection<MyLinkRequest>('/my/link-requests')
  const submit = useApiAction()
  const withdraw = useApiAction()
  const [form, setForm] = useState(emptyForm)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSent(false)
    const body = {
      student_number: form.student_number,
      student_name: form.student_name,
      date_of_birth: form.date_of_birth || null,
      relationship: form.relationship,
      note: form.note || null,
    }
    if (await submit.run('POST', '/my/link-requests', body)) {
      setForm(emptyForm)
      setSent(true)
      await requests.reload()
    }
  }

  async function handleWithdraw(request: MyLinkRequest) {
    if (!window.confirm(`Withdraw your request for ${request.student_name}?`)) return
    if (await withdraw.run('POST', `/my/link-requests/${request.id}/withdraw`)) await requests.reload()
  }

  return (
    <section className="space-y-8 py-10">
      <div>
        <Link to="/parent" className="text-sm text-teal-700 hover:underline">
          ← My children
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Add a child</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Ask the school to link a child to your account. The school checks that you are the child&apos;s parent or guardian
          before you can see anything, so this can take a few days. They may contact you or ask you to visit the office.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Student number"
            required
            placeholder="On school letters and reports, e.g. S-0001"
            value={form.student_number}
            onChange={(e) => setForm({ ...form, student_number: e.target.value })}
            errors={submit.fieldErrors.student_number}
          />
          <TextField
            label="Child's full name"
            required
            value={form.student_name}
            onChange={(e) => setForm({ ...form, student_name: e.target.value })}
            errors={submit.fieldErrors.student_name}
          />
          <TextField
            label="Date of birth (optional)"
            type="date"
            value={form.date_of_birth}
            onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
            errors={submit.fieldErrors.date_of_birth}
          />
          <TextField
            label="You are the child's…"
            required
            placeholder="mother, father, grandparent, aunt…"
            value={form.relationship}
            onChange={(e) => setForm({ ...form, relationship: e.target.value })}
            errors={submit.fieldErrors.relationship}
          />
        </div>
        <TextField
          label="Anything the school should know (optional)"
          value={form.note}
          maxLength={500}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
          errors={submit.fieldErrors.note}
        />
        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton type="submit" disabled={submit.submitting}>
            Send request
          </PrimaryButton>
          {sent && (
            <p role="status" className="text-sm text-teal-800">
              Request sent. The school will check it.
            </p>
          )}
        </div>
        <ErrorBanner message={submit.error} />
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-medium text-slate-900">Your requests</h2>
        <ErrorBanner message={requests.error ?? withdraw.error} />
        {requests.loading ? (
          <p role="status" className="text-slate-600">
            Loading…
          </p>
        ) : requests.items.length === 0 ? (
          <p className="text-slate-600">You have not asked for any children yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {requests.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-slate-900">
                    {r.student_name} <span className="font-mono text-sm text-slate-600">{r.student_number}</span>
                  </p>
                  <p className="text-sm text-slate-600">
                    As {r.relationship} · sent {formatDate(r.submitted_at)}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">{r.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass[r.status]}`}>
                    {statusLabel[r.status]}
                  </span>
                  {r.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleWithdraw(r)}
                      disabled={withdraw.submitting}
                      aria-label={`Withdraw request for ${r.student_name}`}
                      className="rounded-md px-2 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
