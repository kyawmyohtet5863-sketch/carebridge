import { useState } from 'react'
import { type Column, DataTable } from '../../components/DataTable'
import { ErrorBanner, SelectField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import { codeLabel } from '../../i18n/labels'
import type { AuditCategory, AuditEntry } from '../../types/audit'
import { useAccess } from '../auth/useAccess'

const everything: AuditCategory[] = ['accounts', 'families', 'school', 'reports']
/** What a Sub-admin with audit.read may read; the API decides and checks. */
const limited: AuditCategory[] = ['school', 'reports']

/**
 * /admin/audit: who changed what, newest first (planning report v1.1, section 3:
 * "Settings and audit"). Everything for the Main Admin; school setup and reports
 * for a Sub-admin with audit.read. Governance events only: the API leaves out
 * private portfolio drafts and records with their own history pages.
 */
export function AuditLogPage() {
  const { t, formatDateTime } = useI18n()
  const { isMainAdmin } = useAccess()
  const categories = isMainAdmin ? everything : limited
  const [category, setCategory] = useState('all')
  const [page, setPage] = useState(1)
  const entries = useCollection<AuditEntry>(`/audit-log?category=${category}&page=${page}`)

  const columns: Column<AuditEntry>[] = [
    { header: t('audit.when'), cell: (e) => <span className="whitespace-nowrap">{formatDateTime(e.at)}</span> },
    {
      header: t('audit.who'),
      cell: (e) =>
        e.actor ? (
          <>
            {e.actor.name}
            <span className="block text-xs text-neutral-600">{t(`role.${e.actor.role}`)}</span>
          </>
        ) : (
          <span className="text-neutral-600">{t('audit.system')}</span>
        ),
    },
    { header: t('audit.what'), cell: (e) => <ActionLabel action={e.action} /> },
    { header: t('audit.record'), cell: (e) => e.record ?? <span className="text-neutral-600">—</span> },
    { header: t('audit.changes'), cell: (e) => <Changes entry={e} /> },
  ]

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('audit.title')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t(isMainAdmin ? 'audit.intro' : 'audit.introLimited')}</p>
      </div>

      <div className="max-w-xs">
        <SelectField
          label={t('audit.category')}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">{t('audit.category.all')}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {t(`audit.category.${c}`)}
            </option>
          ))}
        </SelectField>
      </div>

      <ErrorBanner message={entries.error} />
      <DataTable
        rows={entries.items}
        columns={columns}
        rowKey={(e) => e.id}
        loading={entries.loading}
        emptyMessage={t('audit.empty')}
      />
      <Pagination meta={entries.meta} onPageChange={setPage} />
    </section>
  )
}

/** "Subject · changed": the record type and what happened, each translated when known. */
function ActionLabel({ action }: { action: string }) {
  const { t } = useI18n()
  const dot = action.indexOf('.')
  const type = action.slice(0, dot)
  const verb = action.slice(dot + 1)
  return (
    <>
      <span className="font-medium text-neutral-900">{codeLabel(t, 'audit.type.', type)}</span>
      {' · '}
      {codeLabel(t, 'audit.verb.', verb)}
    </>
  )
}

/** Field by field, as stored: the values before and after. */
function Changes({ entry }: { entry: AuditEntry }) {
  const { t } = useI18n()
  const fields = [...new Set([...Object.keys(entry.old_values ?? {}), ...Object.keys(entry.new_values ?? {})])]
  if (fields.length === 0) return <span className="text-neutral-600">—</span>

  return (
    <details>
      <summary className="w-fit cursor-pointer py-1.5 text-primary-700">
        {fields.length === 1 ? t('audit.fields.one') : t('audit.fields.other', { count: fields.length })}
      </summary>
      <dl className="mt-2 space-y-1 text-xs">
        {fields.map((field) => (
          <div key={field}>
            <dt className="font-mono text-neutral-700">{field}</dt>
            <dd className="wrap-anywhere text-neutral-800">
              {entry.old_values && field in entry.old_values && (
                <>
                  <del className="text-neutral-600">{show(entry.old_values[field])}</del>
                  {' → '}
                </>
              )}
              {entry.new_values && field in entry.new_values ? show(entry.new_values[field]) : t('audit.removed')}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : JSON.stringify(value)
}
