import { useState } from 'react'
import { apiDownload } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'
import { useI18n } from '../i18n/I18nContext'
import { errorMessage } from '../i18n/errors'

/**
 * Downloads a published report as a PDF, with labels in the current screen
 * language. The API decides who may download what, exactly as for the screen.
 */
export function DownloadPdfButton({ path }: { path: string }) {
  const i18n = useI18n()
  const { t, locale } = i18n
  const { token } = useAuth()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  async function download() {
    setBusy(true)
    setFailure(null)
    try {
      const { blob, filename } = await apiDownload(`${path}${path.includes('?') ? '&' : '?'}lang=${locale}`, token)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename ?? 'report.pdf'
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setFailure(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
      >
        {busy ? t('report.downloadingPdf') : t('report.downloadPdf')}
      </button>
      {failure !== null && (
        <span role="alert" className="max-w-xs text-sm text-danger-700">
          {errorMessage(failure, i18n)}
        </span>
      )}
    </span>
  )
}
