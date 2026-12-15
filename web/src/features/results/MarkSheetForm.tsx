import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { type I18nValue, useI18n } from '../../i18n/I18nContext'
import type { MarkSheet } from '../../types/results'
import { ReportStatusBadge } from './ReportStatusBadge'

interface Entry {
  mark: string
  comment: string
}

interface MarkSheetFormProps {
  sheet: MarkSheet
  onSaved: () => Promise<void>
}

/** At most two decimal places, never negative. */
const markPattern = /^\d+(\.\d{1,2})?$/

/** The client-side check, so mistakes are shown before anything is sent. */
function markProblem(value: string, max: number, t: I18nValue['t']): string | null {
  const text = value.trim()
  if (text === '') return null
  if (!markPattern.test(text)) return t('marks.badNumber')
  if (Number(text) > max) return t('marks.tooHigh', { max })
  return null
}

export function MarkSheetForm({ sheet, onSaved }: MarkSheetFormProps) {
  const { t } = useI18n()
  const save = useApiAction()
  const [saved, setSaved] = useState(false)
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(
      sheet.students.map((s) => [s.id, { mark: s.mark === null ? '' : String(s.mark), comment: s.comment ?? '' }]),
    ),
  )

  const max = sheet.exam_period.max_mark
  const editable = sheet.students.filter((s) => s.editable)
  const problems = Object.fromEntries(sheet.students.map((s) => [s.id, markProblem(entries[s.id].mark, max, t)]))
  const hasProblems = editable.some((s) => problems[s.id])
  const marked = sheet.students.filter((s) => entries[s.id].mark.trim() !== '').length

  function update(studentId: string, change: Partial<Entry>) {
    setSaved(false)
    setEntries((current) => ({ ...current, [studentId]: { ...current[studentId], ...change } }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (hasProblems || editable.length === 0) return

    // Locked students are left out; the server would refuse them anyway.
    const records = editable.map((s) => {
      const mark = entries[s.id].mark.trim()
      return {
        student_id: s.id,
        mark: mark === '' ? null : Number(mark),
        comment: entries[s.id].comment.trim() || null,
      }
    })

    const result = await save.run('POST', '/results/bulk', {
      section_id: sheet.section.id,
      subject_id: sheet.subject.id,
      exam_period_id: sheet.exam_period.id,
      records,
    })
    if (result) {
      setSaved(true)
      await onSaved()
    }
  }

  if (sheet.students.length === 0) {
    return <p className="text-slate-600">{t('common.noStudentsEnrolled')}</p>
  }

  // Server errors for individual rows arrive as `records.<index>.<field>`, indexed into `editable`.
  const serverRowError = (studentId: string) => {
    const index = editable.findIndex((s) => s.id === studentId)
    return index === -1 ? null : (save.fieldErrors[`records.${index}.mark`]?.[0] ?? null)
  }
  const otherErrors = Object.entries(save.fieldErrors).filter(([key]) => !/^records\.\d+\.mark$/.test(key))

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <p className="text-sm text-slate-600">
        {t('marks.summary', { marked, total: sheet.students.length, max })}
      </p>
      {editable.length < sheet.students.length && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('marks.locked')}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('common.student')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('marks.markHeader', { max })}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('common.comment')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('marks.report')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sheet.students.map((student) => {
              const entry = entries[student.id]
              const error = problems[student.id] ?? serverRowError(student.id)
              const errorId = `mark-error-${student.id}`
              return (
                <tr key={student.id} className="align-top">
                  <td className="px-4 py-2">
                    <span className="font-medium text-slate-900">{student.name}</span>
                    <span className="block font-mono text-xs text-slate-500">{student.student_number}</span>
                  </td>
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={t('marks.markAria', { name: student.name })}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      value={entry.mark}
                      disabled={!student.editable}
                      onChange={(e) => update(student.id, { mark: e.target.value })}
                      className="w-24 rounded-md border border-slate-300 px-2 py-1 focus:border-teal-600 focus:outline-none disabled:bg-slate-50 aria-invalid:border-red-600"
                    />
                    {error && (
                      <p id={errorId} className="mt-1 text-xs text-red-700">
                        {error}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <textarea
                      aria-label={t('marks.commentAria', { name: student.name })}
                      value={entry.comment}
                      maxLength={1000}
                      rows={1}
                      disabled={!student.editable}
                      onChange={(e) => update(student.id, { comment: e.target.value })}
                      className="w-full min-w-48 rounded-md border border-slate-300 px-2 py-1 focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <ReportStatusBadge status={student.report_status} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ErrorBanner message={save.error ?? otherErrors[0]?.[1][0] ?? null} />
      {saved && (
        <p role="status" className="text-sm font-medium text-teal-800">
          {t('marks.saved')}
        </p>
      )}

      {editable.length > 0 && (
        <PrimaryButton type="submit" disabled={save.submitting || hasProblems}>
          {save.submitting ? t('common.saving') : t('marks.save')}
        </PrimaryButton>
      )}
    </form>
  )
}
