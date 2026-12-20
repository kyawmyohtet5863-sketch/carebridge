import { Link } from 'react-router'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import type { PublishedReport } from '../../types/parent'

interface ReceiptPanelProps {
  report: PublishedReport
  /** The report in the API, e.g. /my/children/s-1/reports/r-1 */
  path: string
  /** Where to ask a question about this report. */
  askPath: string
  reload: () => Promise<void>
}

/**
 * "I have received this report", below the report so it is read first. It
 * says plainly that this is not agreement, and where to disagree (planning
 * report v1.1, section 3). Only the current version can be confirmed.
 */
export function ReceiptPanel({ report, path, askPath, reload }: ReceiptPanelProps) {
  const { t, formatDate } = useI18n()
  const action = useApiAction()

  async function confirm() {
    await action.run('POST', `${path}/receipt`, { revision: report.revision })
    // Also after a failure: if the school just published a correction, show it.
    await reload()
  }

  if (report.received_at) {
    return (
      <p role="status" className="text-sm text-neutral-700 print:hidden">
        ✓ {t('receipt.confirmed', { date: formatDate(report.received_at) })}
      </p>
    )
  }
  if (report.revision < report.latest_revision) return null

  return (
    <div className="space-y-3 rounded-lg border border-neutral-200 bg-white p-5 print:hidden">
      <ErrorBanner message={action.error} />
      <p className="text-neutral-700">{t('receipt.explain')}</p>
      <div className="flex flex-wrap items-center gap-4">
        <PrimaryButton type="button" onClick={confirm} disabled={action.submitting}>
          {t('receipt.confirm')}
        </PrimaryButton>
        <Link to={askPath} className="text-sm font-medium text-primary-700 hover:underline">
          {t('receipt.disagree')}
        </Link>
      </div>
    </div>
  )
}
