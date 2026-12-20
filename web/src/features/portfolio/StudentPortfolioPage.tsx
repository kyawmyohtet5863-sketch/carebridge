import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import type { MessageKey } from '../../i18n/en'
import { useI18n } from '../../i18n/I18nContext'
import type { CircleMember, PortfolioEntry, StudentPortfolio } from '../../types/portfolio'
import type { SharingRule } from '../../types/portfolioPolicy'
import { EntryForm } from './EntryForm'
import { EarlierVersions } from './EarlierVersions'
import { NewBadge } from '../../components/NewBadge'
import { useMarkSeen } from '../../hooks/useMarkSeen'
import { ShareForm } from './ShareForm'
import { byMonth, countKinds, isCounted } from './timeline'

interface StudentPortfolioPageProps {
  /** e.g. "/teacher/portfolio" or "/parent". */
  backTo: string
  backLabel: MessageKey
}

/**
 * /teacher/portfolio/:studentId and /parent/children/:studentId/portfolio:
 * one student's growth timeline. Shows the user's own entries (drafts
 * included) and entries others shared with them. The server decides what is
 * visible and checks every change.
 */
export function StudentPortfolioPage({ backTo, backLabel }: StudentPortfolioPageProps) {
  const { t, formatDate } = useI18n()
  const { studentId = '' } = useParams()
  const portfolio = useResource<StudentPortfolio>(`/portfolio/students/${studentId}`)
  useMarkSeen(studentId ? { topic: 'portfolio', student: studentId } : null, portfolio.data?.seen_as_of)
  const [creating, setCreating] = useState(false)
  const data = portfolio.data

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to={backTo} className="text-sm text-primary-700 hover:underline">
          ← {t(backLabel)}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {t('portfolio.title')}
          {data ? ` · ${data.student.name}` : ''}
        </h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('portfolio.intro')}</p>
      </div>

      {portfolio.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={portfolio.status === 404 ? t('portfolio.notFound') : portfolio.error} />
      ) : (
        <>
          {creating ? (
            <EntryForm
              studentId={studentId}
              studentName={data.student.name}
              onCancel={() => setCreating(false)}
              onSaved={async () => {
                setCreating(false)
                await portfolio.reload()
              }}
            />
          ) : (
            <PrimaryButton type="button" onClick={() => setCreating(true)}>
              {t('portfolio.new')}
            </PrimaryButton>
          )}

          {data.entries.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('portfolio.empty')}</p>
          ) : (
            <>
              <YearCounts data={data} />
              {byMonth(data.entries).map(({ month, entries }) => (
                <div key={month} className="space-y-3 border-l-2 border-neutral-200 pl-4">
                  <div>
                    <h2 id={`month-${month}`} className="text-lg font-semibold text-neutral-900">
                      {formatDate(`${month}-01T00:00:00`, { month: 'long', year: 'numeric' })}
                    </h2>
                    <KindCounts entries={entries} />
                  </div>
                  <ul aria-labelledby={`month-${month}`} className="space-y-4">
                    {entries.map((entry) => (
                      <li key={`${entry.id}-${entry.revision}-${entry.status ?? ''}`}>
                        <EntryCard
                          entry={entry}
                          circle={data.circle}
                          sharing={data.sharing}
                          studentId={studentId}
                          studentName={data.student.name}
                          reload={portfolio.reload}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}

/** "5 activities, 3 interests": plain counts of shared entries. Never a score, a share or a comparison. */
function useKindCounts(entries: PortfolioEntry[]): string {
  const { t } = useI18n()
  return countKinds(entries)
    .map(({ kind, count }) => t(`portfolio.count.${kind}.${count === 1 ? 'one' : 'other'}`, { count }))
    .join(t('common.listSeparator'))
}

function KindCounts({ entries }: { entries: PortfolioEntry[] }) {
  const { t } = useI18n()
  const counts = useKindCounts(entries)
  if (!counts) return null
  // An author sees their own drafts listed here too, so say why the number is smaller than the list.
  return (
    <p className="text-sm text-neutral-600">
      {counts}
      {!entries.every(isCounted) && ` · ${t('portfolio.onlyShared')}`}
    </p>
  )
}

function YearCounts({ data }: { data: StudentPortfolio }) {
  const { t } = useI18n()
  const year = data.school_year
  const counts = useKindCounts(data.entries.filter((e) => year && e.occurred_on >= year.starts_on && e.occurred_on <= year.ends_on))
  return year && counts ? <p className="text-neutral-800">{t('portfolio.thisYear', { year: year.name, counts })}</p> : null
}

type Mode = 'view' | 'edit' | 'share' | 'withdraw'

interface EntryCardProps {
  entry: PortfolioEntry
  circle: CircleMember[]
  sharing: SharingRule
  studentId: string
  studentName: string
  reload: () => Promise<void>
}

function EntryCard({ entry, circle, sharing, studentId, studentName, reload }: EntryCardProps) {
  const { t, formatDate, formatDateTime } = useI18n()
  const action = useApiAction()
  const [mode, setMode] = useState<Mode>('view')
  const [withdrawReason, setWithdrawReason] = useState('')

  const done = async () => {
    setMode('view')
    await reload()
  }

  async function withdraw(event: FormEvent) {
    event.preventDefault()
    if (await action.run('POST', `/portfolio/entries/${entry.id}/withdraw`, { reason: withdrawReason.trim() || null }))
      await done()
  }

  async function remove() {
    if (!window.confirm(t('portfolio.deleteConfirm', { title: entry.title }))) return
    if (await action.run('DELETE', `/portfolio/entries/${entry.id}`)) await reload()
  }

  if (mode === 'edit') {
    return (
      <EntryForm
        studentId={studentId}
        studentName={studentName}
        entry={entry}
        onCancel={() => setMode('view')}
        onSaved={done}
      />
    )
  }

  return (
    <article className="rounded-lg border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-600">
            {formatDate(`${entry.occurred_on}T00:00:00`)} · {t(`portfolio.kind.${entry.kind}`)} ·{' '}
            {t(`portfolio.context.${entry.context}`)}
          </p>
          <h3 className="mt-1 text-lg font-semibold text-neutral-900">
            {entry.title}
            {entry.is_new && (
              <>
                {' '}
                <NewBadge label={t('whatsNew.new')} />
              </>
            )}
          </h3>
          <p className="text-sm text-neutral-600">
            {entry.is_mine
              ? t('portfolio.byYou')
              : t('portfolio.by', { name: entry.author.name, role: t(`role.${entry.author.role}`) })}
          </p>
        </div>
        {entry.is_mine && entry.status && <EntryStatus entry={entry} />}
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="font-medium text-neutral-700">{t('portfolio.field.observation')}</dt>
          <dd className="whitespace-pre-line text-neutral-900">{entry.observation}</dd>
        </div>
        {entry.interpretation && (
          <div>
            <dt className="font-medium text-neutral-700">{t('portfolio.field.interpretation')}</dt>
            <dd className="whitespace-pre-line text-neutral-900">{entry.interpretation}</dd>
          </div>
        )}
        {entry.student_words && (
          <div>
            <dt className="font-medium text-neutral-700">{t('portfolio.field.studentWords', { name: studentName })}</dt>
            <dd>
              <blockquote className="border-l-4 border-primary-300 pl-3 whitespace-pre-line text-neutral-900">
                {entry.student_words}
              </blockquote>
            </dd>
          </div>
        )}
        {entry.next_step && (
          <div>
            <dt className="font-medium text-neutral-700">{t('portfolio.field.nextStep')}</dt>
            <dd className="whitespace-pre-line text-neutral-900">{entry.next_step}</dd>
          </div>
        )}
      </dl>

      {entry.revision > 1 && entry.revised_at && (
        <p role="note" className="mt-4 rounded-md border border-accent-200 bg-accent-50 px-3 py-2 text-sm text-accent-900">
          {t('portfolio.revised', { date: formatDateTime(entry.revised_at) })}
          {entry.revision_reason && ` ${t('portfolio.revisedReason', { reason: entry.revision_reason })}`}
        </p>
      )}
      {entry.earlier_versions > 0 && (
        <EarlierVersions entryId={entry.id} count={entry.earlier_versions} studentName={studentName} />
      )}

      {entry.is_mine && entry.status === 'withdrawn' && (
        <p role="note" className="mt-4 rounded-md border border-warning-300 bg-warning-50 px-3 py-2 text-sm text-warning-900">
          {t('portfolio.withdrawnNote', { date: entry.withdrawn_at ? formatDateTime(entry.withdrawn_at) : '' })}
          {entry.withdrawal_reason && ` ${t('portfolio.revisedReason', { reason: entry.withdrawal_reason })}`}
        </p>
      )}

      {entry.is_mine && mode === 'view' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('edit')}
            aria-label={t('portfolio.editAria', { title: entry.title })}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            {t('portfolio.edit')}
          </button>
          <button
            type="button"
            onClick={() => setMode('share')}
            aria-label={t(entry.status === 'shared' ? 'portfolio.changeAudienceAria' : 'portfolio.shareAria', {
              title: entry.title,
            })}
            className="rounded-md bg-primary-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-800"
          >
            {entry.status === 'shared' ? t('portfolio.changeAudience') : t('portfolio.share')}
          </button>
          {entry.status === 'shared' && (
            <button
              type="button"
              onClick={() => setMode('withdraw')}
              aria-label={t('portfolio.withdrawAria', { title: entry.title })}
              className="rounded-md border border-warning-700 px-3 py-1.5 text-sm font-medium text-warning-800 hover:bg-warning-50"
            >
              {t('portfolio.withdraw')}
            </button>
          )}
          {!entry.was_shared && (
            <button
              type="button"
              onClick={remove}
              disabled={action.submitting}
              aria-label={t('portfolio.deleteAria', { title: entry.title })}
              className="rounded-md border border-danger-300 px-3 py-1.5 text-sm font-medium text-danger-700 hover:bg-danger-50 disabled:opacity-60"
            >
              {t('common.delete')}
            </button>
          )}
        </div>
      )}

      {mode === 'share' && (
        <ShareForm entry={entry} circle={circle} sharing={sharing} studentName={studentName} onCancel={() => setMode('view')} onSaved={done} />
      )}

      {mode === 'withdraw' && (
        <form onSubmit={withdraw} className="mt-4 space-y-3 rounded-md border border-warning-300 bg-warning-50 p-4">
          <label htmlFor={`withdraw-${entry.id}`} className="text-sm font-semibold text-neutral-900">
            {t('portfolio.withdrawReason')}
          </label>
          <textarea
            id={`withdraw-${entry.id}`}
            value={withdrawReason}
            maxLength={1000}
            rows={2}
            onChange={(e) => setWithdrawReason(e.target.value)}
            className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 focus:border-primary-600 focus:outline-none"
          />
          <p className="text-xs text-neutral-700">{t('portfolio.withdrawHint')}</p>
          <div className="flex flex-wrap gap-3">
            <PrimaryButton type="submit" disabled={action.submitting}>
              {t('portfolio.withdrawConfirm')}
            </PrimaryButton>
            <button
              type="button"
              onClick={() => setMode('view')}
              className="rounded-md border border-neutral-300 bg-white px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-100"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      <div className="mt-3">
        <ErrorBanner message={action.error} />
      </div>
    </article>
  )
}

/** Private draft, shared with whom, or withdrawn: for the author only. */
function EntryStatus({ entry }: { entry: PortfolioEntry }) {
  const { t } = useI18n()
  if (entry.status === 'draft') {
    return (
      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
        {t('portfolio.status.draft')}
      </span>
    )
  }
  if (entry.status === 'withdrawn') {
    return (
      <span className="rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-800">
        {t('portfolio.status.withdrawn')}
      </span>
    )
  }
  const names = (entry.audience ?? []).map((person) => person.name).join(t('common.listSeparator'))
  return (
    <span className="max-w-xs rounded-md bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800">
      {t('portfolio.status.sharedWith', { names })}
    </span>
  )
}
