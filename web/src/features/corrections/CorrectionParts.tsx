import { TextField } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { Conflict } from './useCorrections'

/** Turns saved values into words, e.g. "Absent (Doctor)" or "72 · “Good work”". */
export type Describe<V> = (values: V | null) => string

/** Above the table after a 409: what happened and what to do. */
export function ConflictBanner({ count, race }: { count: number; race: boolean }) {
  const { t } = useI18n()
  if (!race && count === 0) return null
  return (
    <p role="alert" className="rounded-md border border-warning-300 bg-warning-50 px-3 py-2 text-sm text-warning-900">
      {race
        ? t('corrections.race')
        : count === 1
          ? t('corrections.conflict.one')
          : t('corrections.conflict.other', { count })}
    </p>
  )
}

/** Under one row: what someone else saved, and a way to take it instead of your own entry. */
export function ConflictNote<V>({
  conflict,
  describe,
  onUseSaved,
}: {
  conflict: Conflict<V>
  describe: Describe<V>
  onUseSaved: () => void
}) {
  const { t, formatDateTime } = useI18n()
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-warning-900">
      <span>
        {t('corrections.nowSaved', {
          name: conflict.changed_by ?? t('links.unknown'),
          date: conflict.changed_at ? formatDateTime(conflict.changed_at) : '—',
          value: describe(conflict.current),
        })}
      </span>
      <button
        type="button"
        onClick={onUseSaved}
        aria-label={t('corrections.useSavedAria', { name: conflict.name })}
        className="rounded border border-warning-400 px-1.5 py-0.5 font-medium hover:bg-warning-100"
      >
        {t('corrections.useSaved')}
      </button>
    </div>
  )
}

/** Shown when the changes correct values saved on an earlier day. */
export function ReasonField({
  value,
  onChange,
  errors,
}: {
  value: string
  onChange: (value: string) => void
  errors?: string[]
}) {
  const { t } = useI18n()
  return (
    <div className="max-w-xl space-y-1">
      <p className="text-sm text-neutral-600">{t('corrections.reasonHint')}</p>
      <TextField
        label={t('corrections.reason')}
        required
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        errors={errors}
      />
    </div>
  )
}

/** Every change to one row, newest first. Loaded when opened. */
export function RecordHistory<V>({ path, describe }: { path: string; describe: Describe<V> }) {
  const { t, formatDateTime } = useI18n()
  const history = useResource<HistoryEntry<V>[]>(path)

  if (history.loading) {
    return (
      <p role="status" className="text-sm text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!history.data) return <p className="text-sm text-danger-700">{history.error}</p>
  if (history.data.length === 0) return <p className="text-sm text-neutral-600">{t('corrections.noHistory')}</p>

  return (
    <ol className="space-y-2 text-sm">
      {history.data.map((entry, index) => (
        <li key={index} className="border-l-2 border-neutral-200 pl-3">
          <p className="text-neutral-900">
            {entry.action === 'recorded'
              ? t('corrections.recorded', { value: describe(entry.new) })
              : entry.action === 'removed'
                ? t('corrections.removed', { value: describe(entry.old) })
                : t('corrections.changed', { old: describe(entry.old), new: describe(entry.new) })}
          </p>
          <p className="text-xs text-neutral-500">
            {t('corrections.by', {
              date: entry.changed_at ? formatDateTime(entry.changed_at) : '—',
              name: entry.changed_by ?? t('links.unknown'),
            })}
          </p>
          {entry.reason && <p className="text-xs text-neutral-700">{t('linkRequest.reasonText', { reason: entry.reason })}</p>}
        </li>
      ))}
    </ol>
  )
}

export interface HistoryEntry<V> {
  action: 'recorded' | 'changed' | 'removed'
  old: V | null
  new: V | null
  reason: string | null
  changed_by: string | null
  changed_at: string | null
}
