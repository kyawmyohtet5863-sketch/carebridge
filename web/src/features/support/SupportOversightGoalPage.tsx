import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { OverseenGoalDetail } from '../../types/support'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { GoalCard } from './SupportGoalsPage'

/** /admin/support/:goalId: one goal with its timeline and the student's circle, read only. */
export function SupportOversightGoalPage() {
  const { t } = useI18n()
  const { goalId = '' } = useParams()
  const detail = useResource<OverseenGoalDetail>(`/support-goals/${goalId}`)
  const data = detail.data

  return (
    <section className="max-w-3xl space-y-6">
      <Link to="/admin/support" className="text-sm text-primary-700 hover:underline">
        ← {t('nav.support')}
      </Link>
      {detail.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={detail.status === 404 ? t('oversight.notFound') : detail.error} />
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">
              {t('support.title')} · {data.student.name}
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              {data.student.student_number}
              {data.student.section && ` · ${sectionLabel(data.student.section)}`}
            </p>
          </div>
          <p role="note" className="rounded-md bg-neutral-100 p-3 text-sm text-neutral-700">
            {t('oversight.readOnly')}
          </p>
          <GoalCard goal={data.goal} circle={data.circle} studentId={data.student.id} studentName={data.student.name} reload={detail.reload} />
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">{t('oversight.circle')}</h2>
            {data.circle.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-600">{t('oversight.circleEmpty')}</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {data.circle.map((m) => (
                  <li key={m.id} className="text-neutral-900">
                    {m.name} <span className="text-neutral-600">({t(`role.${m.role}`)}{m.detail ? `, ${m.detail}` : ''})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}
