import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton, SelectField, TextAreaField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { FamilyRequest } from '../../types/requests'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { RequestStatusBadge } from './RequestStatusBadge'

/**
 * /admin/family-requests/:requestId: take a request, then answer it. Only its
 * owner can answer; taking over from someone else asks first.
 */
export function FamilyRequestDetailPage() {
  const { t } = useI18n()
  const { requestId = '' } = useParams()
  const request = useResource<FamilyRequest>(`/family-requests/${requestId}`)

  return (
    <section className="space-y-6">
      <Link to="/admin/family-requests" className="text-sm text-primary-700 hover:underline">
        ← {t('nav.familyRequests')}
      </Link>
      {request.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !request.data ? (
        <ErrorBanner message={request.status === 404 ? t('familyRequest.notFound') : request.error} />
      ) : (
        <RequestView request={request.data} reload={request.reload} />
      )}
    </section>
  )
}

function RequestView({ request, reload }: { request: FamilyRequest; reload: () => Promise<void> }) {
  const { t, formatDate } = useI18n()
  const action = useApiAction()
  const [outcome, setOutcome] = useState('')
  const [response, setResponse] = useState('')
  const open = request.status === 'submitted' || request.status === 'in_progress'

  async function take() {
    const takeOver = request.owner !== null
    if (takeOver && !window.confirm(t('familyRequest.takeOverConfirm', { name: request.owner ?? '' }))) return
    if (await action.run('POST', `/family-requests/${request.id}/take`, { take_over: takeOver })) await reload()
  }

  async function resolve(event: FormEvent) {
    event.preventDefault()
    if (await action.run('POST', `/family-requests/${request.id}/resolve`, { outcome, response })) await reload()
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">
            {t(`familyRequest.type.${request.type}`)} · {t(`familyRequest.topic.${request.topic}`)}
          </h1>
          <p className="mt-1 text-neutral-600">
            {request.student.name} <span className="font-mono text-sm">{request.student.student_number}</span>
            {request.student.section && ` · ${sectionLabel(request.student.section)}`}
          </p>
          <p className="text-neutral-600">
            {t('familyRequest.sentBy', { name: request.guardian.name, date: formatDate(request.submitted_at) })}
          </p>
        </div>
        <RequestStatusBadge status={request.status} />
      </div>

      <div className="space-y-2 rounded-lg border border-neutral-200 bg-white p-5">
        {request.related_on && (
          <p className="text-sm text-neutral-600">
            {t('familyRequest.about', { date: formatDate(`${request.related_on}T00:00:00`) })}
          </p>
        )}
        <p className="whitespace-pre-line text-neutral-900">{request.details}</p>
      </div>

      {open && request.owner && (
        <p className="text-neutral-700">{t('familyRequest.handledBy', { name: request.owner })}</p>
      )}
      <ErrorBanner message={action.error} />
      {open && !request.is_mine && (
        <PrimaryButton type="button" onClick={take} disabled={action.submitting}>
          {t(request.owner ? 'familyRequest.takeOver' : 'familyRequest.take')}
        </PrimaryButton>
      )}

      {open && request.is_mine && (
        <form onSubmit={resolve} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-neutral-900">{t('familyRequest.answer')}</h2>
          {request.type === 'correction' && (
            <p className="text-sm text-neutral-700">{t('familyRequest.correctFirst')}</p>
          )}
          <SelectField
            label={t('familyRequest.outcome')}
            required
            value={outcome}
            errors={action.fieldErrors.outcome}
            onChange={(e) => setOutcome(e.target.value)}
          >
            <option value="">{t('common.select')}</option>
            {request.outcomes.map((value) => (
              <option key={value} value={value}>
                {t(`familyRequest.outcome.${value}`)}
              </option>
            ))}
          </SelectField>
          <TextAreaField
            label={t('familyRequest.response')}
            hint={t('familyRequest.responseHint')}
            required
            rows={4}
            maxLength={2000}
            value={response}
            errors={action.fieldErrors.response}
            onChange={(e) => setResponse(e.target.value)}
          />
          <PrimaryButton type="submit" disabled={action.submitting}>
            {t('familyRequest.resolve')}
          </PrimaryButton>
        </form>
      )}

      {request.outcome && (
        <div className="rounded-lg border border-accent-200 bg-accent-50 p-5 text-accent-900">
          <p className="font-medium">{t(`familyRequest.outcome.${request.outcome}`)}</p>
          <p className="mt-1 whitespace-pre-line">{request.response}</p>
          <p className="mt-1 text-sm">
            {t('familyRequest.answeredBy', {
              name: request.owner ?? '—',
              date: request.resolved_at ? formatDate(request.resolved_at) : '',
            })}
          </p>
        </div>
      )}
    </>
  )
}
