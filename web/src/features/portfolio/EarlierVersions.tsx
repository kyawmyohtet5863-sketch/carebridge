import { useState } from 'react'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { PortfolioRevision } from '../../types/portfolio'

/**
 * A shared entry's earlier versions (planning report v1.1, section 4: readers
 * see the shared revision history). Loaded only when opened.
 */
export function EarlierVersions({ entryId, count, studentName }: { entryId: string; count: number; studentName: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="text-sm font-medium text-primary-700 hover:underline"
      >
        {open
          ? t('portfolio.hideEarlier')
          : count === 1
            ? t('portfolio.showEarlier.one')
            : t('portfolio.showEarlier.other', { count })}
      </button>
      {open && <VersionList entryId={entryId} studentName={studentName} />}
    </div>
  )
}

function VersionList({ entryId, studentName }: { entryId: string; studentName: string }) {
  const { t, formatDate, formatDateTime } = useI18n()
  const versions = useCollection<PortfolioRevision>(`/portfolio/entries/${entryId}/revisions`)

  if (versions.loading) {
    return (
      <p role="status" className="mt-2 text-sm text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (versions.error) return <ErrorBanner message={versions.error} />

  return (
    <ol className="mt-3 space-y-3" aria-label={t('portfolio.earlierVersions')}>
      {versions.items.map((v) => {
        const fields: [string, string | null][] = [
          [t('portfolio.field.observation'), v.observation],
          [t('portfolio.field.interpretation'), v.interpretation],
          [t('portfolio.field.studentWords', { name: studentName }), v.student_words],
          [t('portfolio.field.nextStep'), v.next_step],
        ]
        return (
          <li key={v.revision} className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm">
            <p className="font-medium text-neutral-800">
              {t('portfolio.version', { number: v.revision })} ·{' '}
              {t('portfolio.replacedOn', { date: formatDateTime(v.replaced_at) })}
            </p>
            {v.reason && <p className="text-neutral-600">{t('portfolio.revisedReason', { reason: v.reason })}</p>}
            <p className="mt-2 text-neutral-600">
              {formatDate(`${v.occurred_on}T00:00:00`)} · {t(`portfolio.kind.${v.kind}`)} · {t(`portfolio.context.${v.context}`)}
            </p>
            <p className="font-semibold text-neutral-900">{v.title}</p>
            <dl className="mt-2 space-y-2">
              {fields
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="font-medium text-neutral-700">{label}</dt>
                    <dd className="whitespace-pre-line text-neutral-900">{value}</dd>
                  </div>
                ))}
            </dl>
          </li>
        )
      })}
    </ol>
  )
}
