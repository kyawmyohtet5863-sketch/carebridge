import { type FormEvent, Fragment, useState } from 'react'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import {
  type AttendanceRegister,
  type AttendanceStatus,
  type AttendanceValues,
  attendanceStatuses,
  type RegisterStudent,
} from '../../types/attendance'
import { ConflictBanner, ConflictNote, type Describe, ReasonField, RecordHistory } from '../corrections/CorrectionParts'
import { type SavedRow, useCorrections } from '../corrections/useCorrections'

interface Entry {
  status: AttendanceStatus | null
  remarks: string
}

interface RegisterFormProps {
  register: AttendanceRegister
  onSaved: () => Promise<void>
}

const statusStyle: Record<AttendanceStatus, string> = {
  present: 'peer-checked:bg-primary-700 peer-checked:text-white peer-checked:border-primary-700',
  absent: 'peer-checked:bg-danger-700 peer-checked:text-white peer-checked:border-danger-700',
  late: 'peer-checked:bg-warning-700 peer-checked:text-white peer-checked:border-warning-700',
  leave: 'peer-checked:bg-neutral-600 peer-checked:text-white peer-checked:border-neutral-600',
}

function savedRows(students: RegisterStudent[]): Record<string, SavedRow<AttendanceValues>> {
  return Object.fromEntries(
    students.map((s) => [
      s.id,
      {
        version: s.version,
        values: s.status ? { status: s.status, remarks: s.remarks } : null,
        needsReason: s.needs_reason,
      },
    ]),
  )
}

const asEntry = (values: AttendanceValues | null): Entry => ({ status: values?.status ?? null, remarks: values?.remarks ?? '' })

export function RegisterForm({ register, onSaved }: RegisterFormProps) {
  const { t } = useI18n()
  const save = useApiAction()
  const [done, setDone] = useState(false)
  const [historyFor, setHistoryFor] = useState<string | null>(null)
  const corrections = useCorrections(savedRows(register.students))
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(register.students.map((s) => [s.id, asEntry(corrections.saved[s.id].values)])),
  )

  const readOnly = !register.editable
  const anyLocked = register.students.some((s) => s.locked)
  const unmarked = register.students.filter((s) => !entries[s.id].status)

  const changed = (id: string) => {
    const entry = entries[id]
    const saved = corrections.saved[id].values
    return entry.status !== (saved?.status ?? null) || (entry.remarks.trim() || null) !== (saved?.remarks ?? null)
  }
  // Only rows the user changed are sent, so someone else's change to another row is never overwritten.
  const toSend = register.students.filter((s) => entries[s.id].status && changed(s.id))
  const reasonNeeded = toSend.some((s) => corrections.saved[s.id].needsReason)
  const conflictCount = Object.keys(corrections.conflicts).length

  const describe: Describe<AttendanceValues> = (values) => {
    if (!values) return t('corrections.value.none')
    const status = t(`attendance.status.${values.status}`)
    return values.remarks ? t('corrections.value.withNote', { value: status, note: values.remarks }) : status
  }

  function update(studentId: string, change: Partial<Entry>) {
    setDone(false)
    setEntries((current) => ({ ...current, [studentId]: { ...current[studentId], ...change } }))
  }

  function markRemainingPresent() {
    setDone(false)
    setEntries((current) =>
      Object.fromEntries(
        Object.entries(current).map(([id, entry]) => [id, entry.status ? entry : { ...entry, status: 'present' }]),
      ),
    )
  }

  /** Take what someone else saved instead of this user's entry. */
  function takeSaved(studentId: string) {
    update(studentId, asEntry(corrections.conflicts[studentId].current))
    corrections.resolve(studentId)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (toSend.length === 0 || (reasonNeeded && !corrections.reason.trim())) return

    const body = {
      section_id: register.section.id,
      date: register.date,
      ...(reasonNeeded ? { reason: corrections.reason.trim() } : {}),
      records: toSend.map((s) => ({
        student_id: s.id,
        status: entries[s.id].status,
        remarks: entries[s.id].remarks.trim() || null,
        version: corrections.saved[s.id].version,
      })),
    }
    const result = await save.run<{ data: AttendanceRegister }>(
      'POST',
      '/attendance/bulk',
      body,
      corrections.handleConflict,
    )
    if (result) {
      corrections.accept(savedRows(result.data.data.students))
      setDone(true)
      await onSaved()
    }
  }

  if (register.students.length === 0) {
    return <p className="text-neutral-600">{t('common.noStudentsEnrolled')}</p>
  }

  // Server validation errors for individual rows arrive as `records.<index>.student_id`.
  const rowErrors = Object.entries(save.fieldErrors).filter(([key]) => key.startsWith('records.'))

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {register.day_off ? (
        <p className="rounded-md border border-accent-200 bg-accent-50 px-3 py-2 text-sm text-accent-900">
          {register.day_off.name ? t('register.closed', { name: register.day_off.name }) : t('register.weeklyDayOff')}
        </p>
      ) : (
        readOnly && (
          <p className="rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-900">
            {t(
              register.date > register.today
                ? 'register.future'
                : register.year_closed
                  ? 'register.yearClosed'
                  : 'register.readOnly',
            )}
          </p>
        )
      )}

      {!readOnly && register.year_closed && (
        <p className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
          {t('register.yearClosedAdmin')}
        </p>
      )}

      {!readOnly && anyLocked && (
        <p id="register-locked" className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
          {t('register.locked')}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* On a day off nothing is missing: there was no attendance to take. */}
        {!register.day_off && (
          <p className="text-sm text-neutral-600">
            {unmarked.length === 0
              ? t('register.allMarked', { count: register.students.length })
              : t('register.unmarked', { count: unmarked.length, total: register.students.length })}
          </p>
        )}
        {!readOnly && unmarked.length > 0 && (
          <button
            type="button"
            onClick={markRemainingPresent}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            {t('register.markRemaining')}
          </button>
        )}
      </div>

      <ConflictBanner count={conflictCount} race={corrections.race} />

      {/* On a phone each student is a card: name, then the four choices as large buttons, then remarks. */}
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm max-sm:block">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 max-sm:sr-only">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('common.student')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('common.status')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('common.remarks')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 max-sm:block">
            {register.students.map((student) => {
              const entry = entries[student.id]
              const conflict = corrections.conflicts[student.id]
              return (
                <Fragment key={student.id}>
                  <tr className={`max-sm:block max-sm:px-4 max-sm:py-3 ${conflict ? 'bg-warning-50/60' : ''}`}>
                    <td className="px-4 py-2 max-sm:block max-sm:p-0">
                      <span className="font-medium text-neutral-900">{student.name}</span>
                      <span className="block font-mono text-xs text-neutral-500">{student.student_number}</span>
                      {student.has_history && (
                        <button
                          type="button"
                          onClick={() => setHistoryFor(historyFor === student.id ? null : student.id)}
                          aria-expanded={historyFor === student.id}
                          aria-label={t('corrections.historyAria', { name: student.name })}
                          className="mt-1 text-xs font-medium text-primary-700 hover:underline"
                        >
                          {t('corrections.history')}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2 max-sm:block max-sm:px-0">
                      <fieldset
                        disabled={readOnly || student.locked}
                        aria-describedby={!readOnly && student.locked ? 'register-locked' : undefined}
                      >
                        <legend className="sr-only">{t('register.legend', { name: student.name })}</legend>
                        <div className="flex gap-1 max-sm:grid max-sm:grid-cols-4 max-sm:gap-2">
                          {attendanceStatuses.map((option) => (
                            <label key={option} className="cursor-pointer max-sm:flex">
                              <input
                                type="radio"
                                name={`status-${student.id}`}
                                value={option}
                                checked={entry.status === option}
                                onChange={() => update(student.id, { status: option })}
                                className="peer sr-only"
                              />
                              <span
                                className={`inline-block rounded-md border border-neutral-300 px-2.5 py-1 text-xs font-medium max-sm:flex max-sm:w-full max-sm:items-center max-sm:justify-center max-sm:px-1 max-sm:py-2 max-sm:text-center max-sm:text-sm text-neutral-700 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-600 peer-disabled:cursor-not-allowed peer-disabled:opacity-60 ${statusStyle[option]}`}
                              >
                                {t(`attendance.status.${option}`)}
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      {conflict && (
                        <ConflictNote conflict={conflict} describe={describe} onUseSaved={() => takeSaved(student.id)} />
                      )}
                    </td>
                    <td
                      data-label={t('common.remarks')}
                      className="px-4 py-2 max-sm:block max-sm:px-0 max-sm:pb-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-xs max-sm:before:text-neutral-600 max-sm:before:content-[attr(data-label)]"
                    >
                      <input
                        type="text"
                        aria-label={t('register.remarksAria', { name: student.name })}
                        value={entry.remarks}
                        maxLength={255}
                        disabled={readOnly || student.locked}
                        onChange={(e) => update(student.id, { remarks: e.target.value })}
                        className="w-full min-w-40 rounded-md border border-neutral-300 px-2 py-1 focus:border-primary-600 max-sm:min-w-0 max-sm:py-2 focus:outline-none disabled:bg-neutral-50"
                      />
                    </td>
                  </tr>
                  {historyFor === student.id && (
                    <tr className="max-sm:block">
                      <td colSpan={3} className="bg-neutral-50 px-4 py-3 max-sm:block">
                        <RecordHistory
                          path={`/attendance/history?section_id=${register.section.id}&date=${register.date}&student_id=${student.id}`}
                          describe={describe}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {!readOnly && (reasonNeeded || save.fieldErrors.reason) && (
        <ReasonField value={corrections.reason} onChange={corrections.setReason} errors={save.fieldErrors.reason} />
      )}

      <ErrorBanner message={save.error ?? save.fieldErrors.date?.[0] ?? save.fieldErrors.records?.[0] ?? rowErrors[0]?.[1][0] ?? null} />
      {done && (
        <p role="status" className="text-sm font-medium text-primary-800">
          {t('register.saved')}
        </p>
      )}

      {!readOnly && (
        <PrimaryButton type="submit" disabled={save.submitting || toSend.length === 0}>
          {save.submitting ? t('common.saving') : t('register.save')}
        </PrimaryButton>
      )}
    </form>
  )
}
