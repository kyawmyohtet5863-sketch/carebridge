import { Link } from 'react-router'
import { useCollection } from '../../hooks/useCollection'
import type { LinkRequest } from '../../types/links'
import { useI18n } from '../../i18n/I18nContext'
import { useAuth } from '../auth/AuthContext'
import { useAccess } from '../auth/useAccess'

interface DashboardPageProps {
  title: string
  /** What this role will be able to do here, shown until the features exist. */
  upcoming: string[]
}

/** Placeholder home page for each role, replaced feature by feature. */
export function DashboardPage({ title, upcoming }: DashboardPageProps) {
  const { user } = useAuth()
  const { t } = useI18n()

  return (
    <section className="py-10">
      <p className="text-sm font-medium text-primary-700">{user && t(`role.${user.role}`)}</p>
      <h1 className="mt-1 text-2xl font-semibold text-neutral-900">{title}</h1>
      <p className="mt-2 text-neutral-600">{t('common.welcome', { name: user?.name ?? '' })}</p>

      <div className="mt-8 rounded-lg border border-neutral-200 bg-white p-6">
        <h2 className="font-medium text-neutral-900">{t('overview.comingSoon')}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-neutral-600">
          {upcoming.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function AdminDashboardPage() {
  const access = useAccess()
  const { t } = useI18n()

  return (
    <>
      {access.canAnywhere('guardian_links.verify') && <PendingLinkRequests />}
      <DashboardPage
        title={t('nav.administration')}
        upcoming={[t('overview.upcoming.reports'), t('overview.upcoming.audit')]}
      />
    </>
  )
}

/** The overview's work queue (planning report v1.1, section 3): families waiting for a decision. */
function PendingLinkRequests() {
  const { t } = useI18n()
  const pending = useCollection<LinkRequest>('/link-requests?status=pending&per_page=1')
  const count = pending.meta?.total ?? 0

  if (pending.loading || pending.error || count === 0) return null
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-200 bg-warning-50 p-4">
      <p className="text-warning-900">
        {count === 1 ? t('overview.pending.one') : t('overview.pending.other', { count })}
      </p>
      <Link to="/admin/link-requests" className="text-sm font-medium text-warning-900 underline">
        {t('overview.reviewRequests')}
      </Link>
    </div>
  )
}
