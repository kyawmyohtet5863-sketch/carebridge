import { useCallback, useState } from 'react'
import { ApiError } from '../../api/client'

/** A student someone else saved after this page loaded (409 `record_changed`). */
export interface Conflict<V> {
  student_id: string
  name: string
  /** What is saved now; null when it was removed. */
  current: V | null
  version: string | null
  changed_by: string | null
  changed_at: string | null
}

/** What the server has for one row, as far as this page knows. */
export interface SavedRow<V> {
  version: string | null
  values: V | null
  /** Changing it is a correction of an earlier day and needs a reason. */
  needsReason: boolean
}

/**
 * Safe saving for a whole register or mark sheet (planning report v1.1,
 * section 5):
 * - keeps the version of each row as loaded, to send back with the save;
 * - when someone else saved in between (409), shows their values next to the
 *   user's own, and takes the new version so the next save is a decision,
 *   not an accident;
 * - asks for a reason when a change corrects something saved on an earlier day.
 */
export function useCorrections<V>(initial: Record<string, SavedRow<V>>) {
  const [saved, setSaved] = useState(initial)
  const [conflicts, setConflicts] = useState<Record<string, Conflict<V>>>({})
  /** Someone saved at the very same moment; the server could not say what. */
  const [race, setRace] = useState(false)
  const [reason, setReason] = useState('')

  /** For useApiAction's `handled`: takes care of 409 `record_changed`. */
  const handleConflict = useCallback((err: unknown) => {
    if (!(err instanceof ApiError) || err.status !== 409 || err.code !== 'record_changed') return false

    const list = (err.details.conflicts ?? []) as Conflict<V>[]
    setRace(list.length === 0)
    setConflicts(Object.fromEntries(list.map((c) => [c.student_id, c])))
    setSaved((current) => {
      const next = { ...current }
      for (const c of list) next[c.student_id] = { version: c.version, values: c.current, needsReason: false }
      return next
    })
    return true
  }, [])

  /** After a successful save, with the rows the server returned. */
  const accept = useCallback((rows: Record<string, SavedRow<V>>) => {
    setSaved(rows)
    setConflicts({})
    setRace(false)
    setReason('')
  }, [])

  /** The user chose the saved value over their own for this row. */
  const resolve = useCallback((studentId: string) => {
    setConflicts(({ [studentId]: _done, ...rest }) => rest)
  }, [])

  return { saved, conflicts, race, reason, setReason, handleConflict, accept, resolve }
}
