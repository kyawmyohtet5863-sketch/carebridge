import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { FamilyRequest } from '../../types/requests'
import { RequestView } from './FamilyRequestDetailPage'

/** /teacher/requests/:requestId: answer a request the school handed to this teacher, or hand it back. */
export function TeacherRequestPage() {
  const { t } = useI18n()
  const { requestId = '' } = useParams()
  const request = useResource<FamilyRequest>(`/my/family-requests/${requestId}`)
  const [handedBack, setHandedBack] = useState(false)

  return (
    <section className="space-y-6 py-8">
      <Link to="/teacher/requests" className="text-sm text-primary-700 hover:underline">
        ← {t('nav.familyRequests')}
      </Link>
      {handedBack ? (
        <p role="status" className="rounded-lg border border-neutral-200 bg-white p-5 text-neutral-800">
          {t('familyRequest.handedBack')}
        </p>
      ) : request.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !request.data ? (
        <ErrorBanner message={request.status === 404 ? t('teacherRequests.notFound') : request.error} />
      ) : (
        <RequestView
          request={request.data}
          reload={request.reload}
          base="/my/family-requests"
          asTeacher
          onHandedBack={() => setHandedBack(true)}
        />
      )}
    </section>
  )
}
