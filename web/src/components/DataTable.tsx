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

  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className="px-4 py-2 font-medium">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.header} className="px-4 py-2 text-neutral-800">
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
