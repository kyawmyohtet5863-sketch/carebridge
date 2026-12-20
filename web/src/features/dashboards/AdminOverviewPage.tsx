import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { type I18nValue, useI18n } from '../../i18n/I18nContext'
import type { Overview } from '../../types/overview'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAuth } from '../auth/AuthContext'
import { dayLabel } from '../calendar/weekday'

interface Task {
  key: string
  text: ReactNode
  oldestAt: string | null
  to: string
  action: string
}

/**
 * /admin: what is waiting for this administrator, oldest first (planning
 * report v1.1, section 3). Only what they may handle, as counts: no names
 * and no comparisons between children.
 */
export function AdminOverviewPage() {
  const { user } = useAuth()
  const { t, formatDate } = useI18n()
  const overview = useResource<Overview>('/overview')
  const tasks = overview.data ? tasksFrom(overview.data, t, formatDate) : []

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary-700">{user && t(`role.${user.role}`)}</p>
        <h1 className="mt-1 text-2xl font-semibold text-neutral-900">{t('nav.administration')}</h1>
        <p className="mt-2 text-neutral-600">{t('common.welcome', { name: user?.name ?? '' })}</p>
      </div>

      <div className="space-y-3">
        <h2 id="waiting-heading" className="text-lg font-semibold text-neutral-900">
          {t('overview.waiting')}
        </h2>
        <ErrorBanner message={overview.error} />
        {overview.loading ? (
          <p role="status" className="text-neutral-600">
            {t('common.loading')}
          </p>
        ) : (
          overview.data &&
          (tasks.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('overview.nothing')}</p>
          ) : (
            <ul aria-labelledby="waiting-heading" className="space-y-3">
              {tasks.map((task) => (
                <li
                  key={task.key}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4"
                >
                  <div>
                    <p className="text-neutral-900">{task.text}</p>
                    {task.oldestAt && (
                      <p className="text-sm text-neutral-600">
                        {t('overview.since', { date: formatDate(task.oldestAt, { day: 'numeric', month: 'long' }) })}
                      </p>
                    )}
                  </div>
                  <Link
                    to={task.to}
                    className="rounded-md bg-primary-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-800"
                  >
                    {task.action}
                  </Link>
                </li>
              ))}
            </ul>
          ))
        )}
      </div>
    </section>
  )
}

type Translate = ReturnType<typeof useI18n>['t']

/** One task per kind of work (and per class and period for reports): lessons without cover, then the longest waiting. */
function tasksFrom(overview: Overview, t: Translate, formatDate: I18nValue['formatDate']): Task[] {
  const tasks: Task[] = []
  const links = overview.link_requests
  if (links && links.waiting > 0) {
    tasks.push({
      key: 'links',
      text: links.waiting === 1 ? t('overview.pending.one') : t('overview.pending.other', { count: links.waiting }),
      oldestAt: links.oldest_at,
      to: '/admin/link-requests',
      action: t('overview.reviewRequests'),
    })
  }
  const requests = overview.family_requests
  if (requests && requests.new + requests.mine > 0) {
    const parts = [
      requests.new > 0 && (requests.new === 1 ? t('overview.requestsNew.one') : t('overview.requestsNew.other', { count: requests.new })),
      requests.mine > 0 &&
        (requests.mine === 1 ? t('overview.requestsMine.one') : t('overview.requestsMine.other', { count: requests.mine })),
    ].filter(Boolean)
    tasks.push({
      key: 'requests',
      text: parts.join(' '),
      oldestAt: requests.oldest_at,
      to: '/admin/family-requests',
      action: t('overview.openRequests'),
    })
  }
  const support = overview.support
  if (support && support.past_follow_up > 0) {
    tasks.push({
      key: 'support',
      text:
        support.past_follow_up === 1
          ? t('overview.support.one')
          : t('overview.support.other', { count: support.past_follow_up }),
      // A school day, not a moment: no offset, so it is shown as that day.
      oldestAt: support.earliest_follow_up_on && `${support.earliest_follow_up_on}T00:00:00`,
      to: '/admin/support',
      action: t('overview.openSupport'),
    })
  }
  for (const row of overview.reports ?? []) {
    const vars = { count: row.submitted, section: sectionLabel(row.section), period: row.exam_period.name }
    tasks.push({
      key: `reports-${row.section.id}-${row.exam_period.id}`,
      text: row.submitted === 1 ? t('overview.reports.one', vars) : t('overview.reports.other', vars),
      oldestAt: row.oldest_at,
      to: `/admin/reports?section=${row.section.id}&period=${row.exam_period.id}`,
      action: t('overview.reviewReports'),
    })
  }
  // Nothing known about when it started waiting: last.
  tasks.sort((a, b) => (a.oldestAt ?? '9999').localeCompare(b.oldestAt ?? '9999'))
  // Before all of it: a class without a teacher cannot wait its turn.
  const cover = overview.cover
  if (cover?.first_on) {
    const vars = { count: cover.lessons, date: dayLabel(cover.first_on, t, formatDate) }
    tasks.unshift({
      key: 'cover',
      text: cover.lessons === 1 ? t('overview.cover.one', vars) : t('overview.cover.other', vars),
      oldestAt: null,
      to: '/admin/absences',
      action: t('overview.openCover'),
    })
  }
  return tasks
}
