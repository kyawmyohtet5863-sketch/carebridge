import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import { type AttendanceRegister, type AttendanceStatus, attendanceStatuses } from '../../types/attendance'

interface Entry {
  status: AttendanceStatus | null
  remarks: string
}

interface RegisterFormProps {
  register: AttendanceRegister
  onSaved: () => Promise<void>
}

const statusStyle: Record<AttendanceStatus, string> = {
  present: 'peer-checked:bg-teal-700 peer-checked:text-white peer-checked:border-teal-700',
  absent: 'peer-checked:bg-red-700 peer-checked:text-white peer-checked:border-red-700',
  late: 'peer-checked:bg-amber-500 peer-checked:text-white peer-checked:border-amber-500',
  leave: 'peer-checked:bg-slate-600 peer-checked:text-white peer-checked:border-slate-600',
}

export function RegisterForm({ register, onSaved }: RegisterFormProps) {
  const { t } = useI18n()
  const save = useApiAction()
  const [saved, setSaved] = useState(false)
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(register.students.map((s) => [s.id, { status: s.status, remarks: s.remarks ?? '' }])),
  )

  const readOnly = !register.editable
  const unmarked = register.students.filter((s) => !entries[s.id].status)

  function update(studentId: string, change: Partial<Entry>) {
    setSaved(false)
    setEntries((current) => ({ ...current, [studentId]: { ...current[studentId], ...change } }))
  }

  function markRemainingPresent() {
    setSaved(false)
    setEntries((current) =>
      Object.fromEntries(
        Object.entries(current).map(([id, entry]) => [id, entry.status ? entry : { ...entry, status: 'present' }]),
      ),
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const records = register.students
      .filter((s) => entries[s.id].status)
      .map((s) => ({ student_id: s.id, status: entries[s.id].status, remarks: entries[s.id].remarks.trim() || null }))

    if (records.length === 0) return

    const result = await save.run('POST', '/attendance/bulk', {
      section_id: register.section.id,
      date: register.date,
      records,
    })
    if (result) {
      setSaved(true)
      await onSaved()
    }
  }

  if (register.students.length === 0) {
    return <p className="text-slate-600">{t('common.noStudentsEnrolled')}</p>
  }

  // Server validation errors for individual rows arrive as `records.<index>.student_id`.
  const rowErrors = Object.entries(save.fieldErrors).filter(([key]) => key.startsWith('records.'))

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {readOnly && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('register.readOnly')}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {unmarked.length === 0
            ? t('register.allMarked', { count: register.students.length })
            : t('register.unmarked', { count: unmarked.length, total: register.students.length })}
        </p>
        {!readOnly && unmarked.length > 0 && (
          <button
            type="button"
            onClick={markRemainingPresent}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {t('register.markRemaining')}
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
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
          <tbody className="divide-y divide-slate-100">
            {register.students.map((student) => {
              const entry = entries[student.id]
              return (
                <tr key={student.id}>
                  <td className="px-4 py-2">
                    <span className="font-medium text-slate-900">{student.name}</span>
                    <span className="block font-mono text-xs text-slate-500">{student.student_number}</span>
                  </td>
                  <td className="px-4 py-2">
                    <fieldset disabled={readOnly}>
                      <legend className="sr-only">{t('register.legend', { name: student.name })}</legend>
                      <div className="flex gap-1">
                        {attendanceStatuses.map((option) => (
                          <label key={option} className="cursor-pointer">
                            <input
                              type="radio"
                              name={`status-${student.id}`}
                              value={option}
                              checked={entry.status === option}
                              onChange={() => update(student.id, { status: option })}
                              className="peer sr-only"
                            />
                            <span
                              className={`inline-block rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600 peer-disabled:cursor-not-allowed peer-disabled:opacity-60 ${statusStyle[option]}`}
                            >
                              {t(`attendance.status.${option}`)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </td>
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      aria-label={t('register.remarksAria', { name: student.name })}
                      value={entry.remarks}
                      maxLength={255}
                      disabled={readOnly}
                      onChange={(e) => update(student.id, { remarks: e.target.value })}
                      className="w-full min-w-40 rounded-md border border-slate-300 px-2 py-1 focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ErrorBanner message={save.error ?? save.fieldErrors.date?.[0] ?? rowErrors[0]?.[1][0] ?? null} />
      {saved && (
        <p role="status" className="text-sm font-medium text-teal-800">
          {t('register.saved')}
        </p>
      )}

      {!readOnly && (
        <PrimaryButton type="submit" disabled={save.submitting || unmarked.length === register.students.length}>
          {save.submitting ? t('common.saving') : t('register.save')}
        </PrimaryButton>
      )}
    </form>
  )
}
