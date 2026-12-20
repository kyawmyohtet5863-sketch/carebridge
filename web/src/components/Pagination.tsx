import type { PageMeta } from '../hooks/useCollection'
import { useI18n } from '../i18n/I18nContext'

interface PaginationProps {
  meta: PageMeta | null
  onPageChange: (page: number) => void
}

export function Pagination({ meta, onPageChange }: PaginationProps) {
  const { t } = useI18n()

  if (!meta || meta.last_page <= 1) return null

  return (
    <nav aria-label={t('pagination.label')} className="flex items-center justify-between text-sm text-neutral-600">
      <span>
        {t('pagination.summary', { page: meta.current_page, pages: meta.last_page, total: meta.total })}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={meta.current_page <= 1}
          onClick={() => onPageChange(meta.current_page - 1)}
          className="rounded-md border border-neutral-300 px-3 py-1.5 hover:bg-neutral-100 disabled:opacity-50"
        >
          {t('pagination.previous')}
        </button>
        <button
          type="button"
          disabled={meta.current_page >= meta.last_page}
          onClick={() => onPageChange(meta.current_page + 1)}
          className="rounded-md border border-neutral-300 px-3 py-1.5 hover:bg-neutral-100 disabled:opacity-50"
        >
          {t('pagination.next')}
        </button>
      </div>
    </nav>
  )
}
