import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Child, NextStep } from '../../types/parent'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAuth } from '../auth/AuthContext'

/** /parent: the guardian's linked children. */
export function ParentHomePage() {
  const { user } = useAuth()
  const { t } = useI18n()
  const children = useCollection<Child>('/my/children')

  return (
    <section className="space-y-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary-700">{t('parent.kicker')}</p>
          <h1 className="mt-1 text-2xl font-semibold text-neutral-900">{t('parent.title')}</h1>
          <p className="mt-2 text-neutral-600">{t('parent.welcome', { name: user?.name ?? '' })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/parent/requests"
            className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
          >
            {t('myRequests.title')}
          </Link>
          <Link
            to="/parent/add-child"
            className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
          >
            {t('parent.addChild')}
          </Link>
        </div>
      </div>

      <ErrorBanner message={children.error} />

      {children.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : children.items.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">
          {t('parent.empty')}{' '}
          <Link to="/parent/add-child" className="text-primary-700 underline">
            {t('parent.emptyLink')}
          </Link>
          .
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {children.items.map((child) => (
            <li key={child.id} className="rounded-lg border border-neutral-200 bg-white p-5">
              <h2 className="text-lg font-semibold text-neutral-900">{child.name}</h2>
              <p className="text-sm text-neutral-600">
                {child.section ? sectionLabel(child.section) : t('parent.notEnrolled')}
                {!child.is_active && ` · ${t('parent.noLongerEnrolled')}`}
              </p>
              <p className="mt-3 text-sm text-neutral-600">
                {child.published_reports_count === 0
                  ? t('parent.noReports')
                  : child.published_reports_count === 1
                    ? t('parent.reportCount.one')
                    : t('parent.reportCount.other', { count: child.published_reports_count })}
                {child.new_reports_count > 0 && (
                  <span className="ml-2 rounded-full bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-900">
                    {t('receipt.newCount', { count: child.new_reports_count })}
                  </span>
                )}
              </p>
              {child.goals_to_answer > 0 && (
                <p className="mt-3 rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-900">
                  {child.goals_to_answer === 1 ? t('parent.goalsToAnswer.one') : t('parent.goalsToAnswer.other', { count: child.goals_to_answer })}{' '}
                  <Link
                    to={`/parent/children/${child.id}/support`}
                    aria-label={t('parent.goalsToAnswerFor', { name: child.name })}
                    className="font-medium underline"
                  >
                    {t('parent.goalsToAnswerLink')}
                  </Link>
                </p>
              )}
              {(child.new_entries > 0 || child.new_answers > 0) && (
                <ul className="mt-3 space-y-1 text-sm" aria-label={t('whatsNew.forChild', { name: child.name })}>
                  {child.new_entries > 0 && (
                    <li>
                      <Link to={`/parent/children/${child.id}/portfolio`} className="font-medium text-primary-700 hover:underline">
                        {child.new_entries === 1 ? t('whatsNew.entries.one') : t('whatsNew.entries.other', { count: child.new_entries })}
                      </Link>
                    </li>
                  )}
                  {child.new_answers > 0 && (
                    <li>
                      <Link to="/parent/requests" className="font-medium text-primary-700 hover:underline">
                        {child.new_answers === 1 ? t('whatsNew.answers.one') : t('whatsNew.answers.other', { count: child.new_answers })}
                      </Link>
                    </li>
                  )}
                </ul>
              )}
              {child.next_steps.length > 0 && <NextSteps steps={child.next_steps} />}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/parent/children/${child.id}/reports`}
                  aria-label={t('parent.reportsFor', { name: child.name })}
                  className="rounded-md bg-primary-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-800"
                >
                  {t('parent.reports')}
                </Link>
                <Link
                  to={`/parent/children/${child.id}/attendance`}
                  aria-label={t('parent.attendanceFor', { name: child.name })}
                  className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                >
                  {t('parent.attendance')}
                </Link>
                {child.is_active && child.section && (
                  <Link
                    to={`/parent/children/${child.id}/timetable`}
                    aria-label={t('parent.timetableFor', { name: child.name })}
                    className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                  >
                    {t('childTimetable.title')}
                  </Link>
                )}
                {/* Growth and support are for current students (StudentCircle). */}
                {child.is_active && (
                  <Link
                    to={`/parent/children/${child.id}/portfolio`}
                    aria-label={t('parent.portfolioFor', { name: child.name })}
                    className="rounded-md px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                  >
                    {t('portfolio.title')}
                  </Link>
                )}
                {child.is_active && (
                  <Link
                    to={`/parent/children/${child.id}/support`}
                    aria-label={t('support.openFor', { name: child.name })}
                    className="rounded-md px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
                  >
                    {t('support.title')}
                  </Link>
                )}
              </div>
              <Link
                to={`/parent/children/${child.id}/profile`}
                aria-label={t('parent.detailsWrongFor', { name: child.name })}
                className="mt-3 inline-block text-sm text-primary-700 hover:underline"
              >
                {t('parent.detailsWrong')}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Agreed next steps (planning report v1.1, section 3): one practical action each, who helps, and when to look again. */
function NextSteps({ steps }: { steps: NextStep[] }) {
  const { t, formatDate } = useI18n()
  return (
    <div className="mt-3">
      <h3 className="text-sm font-medium text-neutral-900">{t('parent.nextSteps')}</h3>
      <ul className="mt-1 space-y-2">
        {steps.map((step) => (
          <li key={step.id} className="rounded-md bg-neutral-50 px-3 py-2 text-sm">
            <p className="font-medium text-neutral-900">{step.title}</p>
            <p className="text-neutral-700">{step.action}</p>
            <p className="text-neutral-600">
              {[
                step.responsible_is_you
                  ? t('parent.nextStepWithYou')
                  : step.responsible && t('parent.nextStepWith', { name: step.responsible }),
                step.follow_up_on &&
                  t('parent.nextStepFollowUp', { date: formatDate(`${step.follow_up_on}T00:00:00`, { day: 'numeric', month: 'long' }) }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
