import type { ReactNode } from 'react'
import { useI18n } from '../i18n/I18nContext'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
}

interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string | number
  loading?: boolean
  emptyMessage: string
}

export function DataTable<T>({ rows, columns, rowKey, loading, emptyMessage }: DataTableProps<T>) {
  const { t } = useI18n()
  if (loading) {
    return (
      <p role="status" className="py-6 text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }

  if (rows.length === 0) {
    return <p className="py-6 text-neutral-600">{emptyMessage}</p>
  }

  // Below the sm width each row is shown as a small card: every value on its own
  // line after its column name, so nothing is squeezed or hidden to the side.
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm max-sm:block">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 max-sm:sr-only">
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className="px-4 py-2 font-medium">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100 max-sm:block">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="max-sm:block max-sm:px-4 max-sm:py-3">
              {columns.map((column) => (
                <td
                  key={column.header}
                  data-label={column.header}
                  className="px-4 py-2 text-neutral-800 max-sm:grid max-sm:grid-cols-[7rem_minmax(0,1fr)] max-sm:gap-x-3 max-sm:px-0 max-sm:py-1 max-sm:before:text-neutral-600 max-sm:before:content-[attr(data-label)] max-sm:*:col-start-2 max-sm:*:justify-self-start"
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
