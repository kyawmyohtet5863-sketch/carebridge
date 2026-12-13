import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { ChildProfile } from '../../types/parent'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { RequestStatusBadge } from '../family-requests/RequestStatusBadge'

/**
 * /parent/children/:studentId/profile: what the school records about a child
 * (planning report v1.1, section 3, Family: "Child profile"). Read only: each
 * fact links to a correction request with the form filled in, so the school
 * checks the change and the record keeps its history.
 */
export function ChildProfilePage() {
  const { studentId = '' } = useParams()
  const { t, formatDate } = useI18n()
  const profile = useResource<ChildProfile>(`/my/children/${studentId}/profile`)
  const data = profile.data
  const day = (date: string) => formatDate(`${date}T00:00:00`)

  const ask = (about: string) => (
    <Link
      to={`/parent/requests?child=${studentId}&topic=profile&about=${encodeURIComponent(about)}`}
      aria-label={t('childProfile.askAbout', { about })}
      className="text-sm whitespace-nowrap text-primary-700 hover:underline"
    >
      {t('childProfile.ask')}
    </Link>
  )
  const row = (label: string, value: ReactNode, correctable = true) => (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-neutral-100 py-3 first:border-t-0">
      <dt className="w-full text-sm text-neutral-500 sm:w-48">{label}</dt>
      <dd className="min-w-0 flex-1 text-neutral-900">{value}</dd>
      {correctable && ask(label)}
    </div>
  )

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/parent" className="text-sm text-primary-700 hover:underline">
          {t('parent.backToChildren')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('childProfile.title')}
          {data ? ` · ${data.name}` : ''}
        </h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('childProfile.intro')}</p>
      </div>

      {profile.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={profile.status === 404 ? t('parent.childNotLinked') : profile.error} />
      ) : (
        <>
          {data.open_corrections.length > 0 && (
            <div className="rounded-lg border border-primary-200 bg-primary-50 p-4">
              <h2 className="font-semibold text-neutral-900">{t('childProfile.openCorrections')}</h2>
              <ul className="mt-2 space-y-2">
                {data.open_corrections.map((r) => (
                  <li key={r.id} className="text-sm text-neutral-800">
                    <RequestStatusBadge status={r.status} />{' '}
                    {t('childProfile.sentOn', { date: formatDate(r.submitted_at) })}: {r.details}
                  </li>
                ))}
              </ul>
              <Link to="/parent/requests" className="mt-2 inline-block text-sm text-primary-700 hover:underline">
                {t('childProfile.seeRequests')}
              </Link>
            </div>
          )}

          <div className="rounded-lg border border-neutral-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-neutral-900">{t('childProfile.record')}</h2>
            <dl className="mt-2">
              {row(t('childProfile.name'), data.name)}
              {row(t('childProfile.studentNumber'), <span className="font-mono">{data.student_number}</span>)}
              {row(
                t('childProfile.dateOfBirth'),
                data.date_of_birth ? day(data.date_of_birth) : <span className="text-neutral-500">{t('childProfile.notRecorded')}</span>,
              )}
              {row(
                t('childProfile.class'),
                data.section ? sectionLabel(data.section) : <span className="text-neutral-500">{t('childProfile.noClass')}</span>,
              )}
              {row(t('childProfile.status'), data.is_active ? t('childProfile.enrolled') : t('parent.noLongerEnrolled'))}
            </dl>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-neutral-900">{t('childProfile.yourLink')}</h2>
            <dl className="mt-2">
              {row(t('childProfile.relationship'), data.link.relationship || '—')}
              {data.link.verified_on && row(t('childProfile.verifiedOn'), day(data.link.verified_on), false)}
              {data.link.expires_on && row(t('childProfile.expiresOn'), day(data.link.expires_on), false)}
            </dl>
            <p className="mt-2 text-sm text-neutral-600">{t('childProfile.othersNotShown')}</p>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-neutral-900">{t('childProfile.teachers')}</h2>
            {data.teachers.length === 0 ? (
              <p className="mt-2 text-neutral-600">{t('childProfile.noTeachers')}</p>
            ) : (
              <ul className="mt-2 divide-y divide-neutral-100">
                {data.teachers.map((teacher) => (
                  <li key={teacher.name} className="py-2">
                    <span className="font-medium text-neutral-900">{teacher.name}</span>
                    <span className="text-neutral-600"> · {teacher.subjects}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {data.classes.length > 1 && (
            <div className="rounded-lg border border-neutral-200 bg-white p-5">
              <h2 className="text-lg font-semibold text-neutral-900">{t('childProfile.classes')}</h2>
              <ul className="mt-2 space-y-1 text-neutral-800">
                {data.classes.map((section) => (
                  <li key={section.id}>{sectionLabel(section)}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  )
}
