import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { LinkRequestStatus, MyLinkRequest } from '../../types/links'

const emptyForm = { student_number: '', student_name: '', date_of_birth: '', relationship: '', note: '' }

const statusClass: Record<LinkRequestStatus, string> = {
  pending: 'bg-warning-50 text-warning-800',
  approved: 'bg-primary-50 text-primary-800',
  rejected: 'bg-neutral-100 text-neutral-700',
  withdrawn: 'bg-neutral-100 text-neutral-700',
}

/**
 * /parent/add-child: ask the school to link a child to this account. The
 * request alone shows nothing: the school checks the relationship first
 * (planning report v1.1, section 5).
 */
export function AddChildPage() {
  const { t, formatDate } = useI18n()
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
    if (!window.confirm(t('addChild.withdrawConfirm', { name: request.student_name }))) return
    if (await withdraw.run('POST', `/my/link-requests/${request.id}/withdraw`)) await requests.reload()
  }

  return (
    <section className="space-y-8 py-10">
      <div>
        <Link to="/parent" className="text-sm text-primary-700 hover:underline">
          {t('parent.backToChildren')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('addChild.title')}</h1>
        <p className="mt-2 max-w-2xl text-neutral-600">{t('addChild.intro')}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('addChild.studentNumber')}
            required
            placeholder={t('addChild.studentNumberHint')}
            value={form.student_number}
            onChange={(e) => setForm({ ...form, student_number: e.target.value })}
            errors={submit.fieldErrors.student_number}
          />
          <TextField
            label={t('addChild.studentName')}
            required
            value={form.student_name}
            onChange={(e) => setForm({ ...form, student_name: e.target.value })}
            errors={submit.fieldErrors.student_name}
          />
          <TextField
            label={t('addChild.dateOfBirth')}
            type="date"
            value={form.date_of_birth}
            onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
            errors={submit.fieldErrors.date_of_birth}
          />
          <TextField
            label={t('addChild.relationship')}
            required
            placeholder={t('addChild.relationshipHint')}
            value={form.relationship}
            onChange={(e) => setForm({ ...form, relationship: e.target.value })}
            errors={submit.fieldErrors.relationship}
          />
        </div>
        <TextField
          label={t('addChild.note')}
          value={form.note}
          maxLength={500}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
          errors={submit.fieldErrors.note}
        />
        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton type="submit" disabled={submit.submitting}>
            {t('addChild.send')}
          </PrimaryButton>
          {sent && (
            <p role="status" className="text-sm text-primary-800">
              {t('addChild.sent')}
            </p>
          )}
        </div>
        <ErrorBanner message={submit.error} />
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-medium text-neutral-900">{t('addChild.yourRequests')}</h2>
        <ErrorBanner message={requests.error ?? withdraw.error} />
        {requests.loading ? (
          <p role="status" className="text-neutral-600">
            {t('common.loading')}
          </p>
        ) : requests.items.length === 0 ? (
          <p className="text-neutral-600">{t('addChild.noRequests')}</p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {requests.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-neutral-900">
                    {r.student_name} <span className="font-mono text-sm text-neutral-600">{r.student_number}</span>
                  </p>
                  <p className="text-sm text-neutral-600">
                    {t('addChild.requestLine', { relationship: r.relationship, date: formatDate(r.submitted_at) })}
                  </p>
                  <p className="mt-1 text-sm text-neutral-700">{t(`addChild.message.${r.status}`)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass[r.status]}`}>
                    {t(`addChild.status.${r.status}`)}
                  </span>
                  {r.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleWithdraw(r)}
                      disabled={withdraw.submitting}
                      aria-label={t('addChild.withdrawAria', { name: r.student_name })}
                      className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
                    >
                      {t('addChild.withdraw')}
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
