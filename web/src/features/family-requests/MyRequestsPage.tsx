import { type FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ErrorBanner, PrimaryButton, SelectField, TextAreaField, TextField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Child } from '../../types/parent'
import {
  type FamilyRequestTopic,
  type FamilyRequestType,
  type MyFamilyRequest,
  requestTopics,
  requestTypes,
} from '../../types/requests'
import { RequestStatusBadge } from './RequestStatusBadge'
import { NewBadge } from '../../components/NewBadge'
import { useMarkSeen } from '../../hooks/useMarkSeen'

/**
 * /parent/requests: ask the school for a correction or a conversation, and
 * read the answers. Other pages link here with the form filled in:
 * ?child=<id>&topic=attendance&about=November 2026.
 *
 * The page never suggests an immediate reply or a notification: neither
 * exists (planning report v1.1, section 5).
 */
export function MyRequestsPage() {
  const { t } = useI18n()
  const [page, setPage] = useState(1)
  const requests = useCollection<MyFamilyRequest>(`/my/requests?page=${page}`)
  // Newest first, so the first page is where new answers show.
  useMarkSeen(page === 1 ? { topic: 'requests' } : null, requests.seenAsOf)
  const children = useCollection<Child>('/my/children')

  async function handleSent() {
    if (page === 1) await requests.reload()
    else setPage(1)
  }

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/parent" className="text-sm text-primary-700 hover:underline">
          {t('parent.backToChildren')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('myRequests.title')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('myRequests.intro')}</p>
        <p className="mt-2 max-w-3xl text-sm font-medium text-neutral-700">{t('myRequests.urgent')}</p>
      </div>

      <ErrorBanner message={children.error} />
      {!children.loading && children.items.length > 0 && <RequestForm linked={children.items} onSent={handleSent} />}

      <h2 className="text-lg font-semibold text-neutral-900">{t('myRequests.sent')}</h2>
      <ErrorBanner message={requests.error} />
      {requests.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : requests.items.length === 0 ? (
        !requests.error && <p className="text-neutral-600">{t('myRequests.none')}</p>
      ) : (
        <ul className="space-y-4">
          {requests.items.map((request) => (
            <li key={request.id}>
              <RequestCard request={request} reload={requests.reload} />
            </li>
          ))}
        </ul>
      )}
      <Pagination meta={requests.meta} onPageChange={setPage} />
    </section>
  )
}

function RequestForm({ linked, onSent }: { linked: Child[]; onSent: () => Promise<void> }) {
  const { t } = useI18n()
  const [search] = useSearchParams()
  const action = useApiAction()
  const linkedChild = linked.find((c) => c.id === search.get('child'))
  const linkedTopic = requestTopics.find((topic) => topic === search.get('topic'))
  const about = search.get('about')
  const [child, setChild] = useState(linkedChild?.id ?? (linked.length === 1 ? linked[0].id : ''))
  const [type, setType] = useState<FamilyRequestType>('correction')
  const [topic, setTopic] = useState<FamilyRequestTopic | ''>(linkedTopic ?? '')
  const [relatedOn, setRelatedOn] = useState('')
  const [details, setDetails] = useState(about ? `${about}: ` : '')
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSent(false)
    const body = { type, topic, details, related_on: relatedOn || null }
    if (await action.run('POST', `/my/children/${child}/requests`, body)) {
      setDetails('')
      setRelatedOn('')
      setSent(true)
      await onSent()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-neutral-900">{t('myRequests.new')}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={t('myRequests.child')} required value={child} onChange={(e) => setChild(e.target.value)}>
          <option value="">{t('common.select')}</option>
          {linked.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('myRequests.type')}
          value={type}
          errors={action.fieldErrors.type}
          onChange={(e) => setType(e.target.value as FamilyRequestType)}
        >
          {requestTypes.map((value) => (
            <option key={value} value={value}>
              {t(`familyRequest.type.${value}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('myRequests.topic')}
          required
          value={topic}
          errors={action.fieldErrors.topic}
          onChange={(e) => setTopic(e.target.value as FamilyRequestTopic | '')}
        >
          <option value="">{t('common.select')}</option>
          {requestTopics.map((value) => (
            <option key={value} value={value}>
              {t(`familyRequest.topic.${value}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('myRequests.date')}
          type="date"
          value={relatedOn}
          errors={action.fieldErrors.related_on}
          onChange={(e) => setRelatedOn(e.target.value)}
        />
      </div>
      <TextAreaField
        label={t(type === 'correction' ? 'myRequests.details.correction' : 'myRequests.details.conversation')}
        required
        rows={4}
        maxLength={2000}
        value={details}
        errors={action.fieldErrors.details}
        onChange={(e) => {
          setSent(false)
          setDetails(e.target.value)
        }}
      />
      <ErrorBanner message={action.error} />
      <div className="flex flex-wrap items-center gap-3">
        <PrimaryButton type="submit" disabled={action.submitting}>
          {t('myRequests.send')}
        </PrimaryButton>
        {sent && (
          <span role="status" className="text-sm text-primary-800">
            {t('myRequests.saved')}
          </span>
        )}
      </div>
    </form>
  )
}

function RequestCard({ request, reload }: { request: MyFamilyRequest; reload: () => Promise<void> }) {
  const { t, formatDate } = useI18n()
  const action = useApiAction()
  const open = request.status === 'submitted' || request.status === 'in_progress'

  async function withdraw() {
    if (!window.confirm(t('myRequests.withdrawConfirm'))) return
    if (await action.run('POST', `/my/requests/${request.id}/withdraw`)) await reload()
  }

  return (
    <article className="space-y-3 rounded-lg border border-neutral-200 bg-white p-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-neutral-900">
            {t(`familyRequest.type.${request.type}`)} · {t(`familyRequest.topic.${request.topic}`)}
          </h3>
          <p className="text-neutral-600">
            {request.student.name} · {t('familyRequest.sentOn', { date: formatDate(request.submitted_at) })}
            {request.related_on &&
              ` · ${t('familyRequest.about', { date: formatDate(`${request.related_on}T00:00:00`) })}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {request.is_new && <NewBadge label={t('whatsNew.newAnswer')} />}
          <RequestStatusBadge status={request.status} />
        </div>
      </div>
      <p className="whitespace-pre-line text-neutral-900">{request.details}</p>
      {request.status === 'submitted' && <p className="text-neutral-600">{t('myRequests.waiting')}</p>}
      {request.status === 'in_progress' && request.owner && (
        <p className="text-neutral-600">{t('familyRequest.handledBy', { name: request.owner })}</p>
      )}
      {request.outcome && (
        <div className="rounded-md border border-accent-200 bg-accent-50 px-3 py-2 text-accent-900">
          <p className="font-medium">{t(`familyRequest.outcome.${request.outcome}`)}</p>
          <p className="mt-1 whitespace-pre-line">{request.response}</p>
          <p className="mt-1 text-xs">
            {t('familyRequest.answeredBy', {
              name: request.owner ?? '—',
              date: request.resolved_at ? formatDate(request.resolved_at) : '',
            })}
          </p>
        </div>
      )}
      <ErrorBanner message={action.error} />
      {open && (
        <button
          type="button"
          onClick={withdraw}
          disabled={action.submitting}
          className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
        >
          {t('myRequests.withdraw')}
        </button>
      )}
    </article>
  )
}
