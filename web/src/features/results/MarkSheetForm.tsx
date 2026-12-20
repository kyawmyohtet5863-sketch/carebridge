import { type FormEvent, Fragment, useState } from 'react'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { type I18nValue, useI18n } from '../../i18n/I18nContext'
import type { MarkSheet, MarkSheetStudent, MarkValues } from '../../types/results'
import { ConflictBanner, ConflictNote, type Describe, ReasonField, RecordHistory } from '../corrections/CorrectionParts'
import { type SavedRow, useCorrections } from '../corrections/useCorrections'
import { ReportStatusBadge } from './ReportStatusBadge'

interface Entry {
  mark: string
  /** Not assessed: no mark, and not a zero. */
  notAssessed: boolean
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

function savedRows(students: MarkSheetStudent[]): Record<string, SavedRow<MarkValues>> {
  return Object.fromEntries(
    students.map((s) => [
      s.id,
      {
        version: s.version,
        values:
          s.mark === null && !s.not_assessed && s.comment === null
            ? null
            : { mark: s.mark, not_assessed: s.not_assessed, comment: s.comment },
        needsReason: s.needs_reason,
      },
    ]),
  )
}

const asEntry = (values: MarkValues | null): Entry => ({
  mark: values?.mark == null ? '' : String(values.mark),
  notAssessed: values?.not_assessed ?? false,
  comment: values?.comment ?? '',
})

const markOf = (entry: Entry) =>
  entry.notAssessed || entry.mark.trim() === '' ? null : Number(entry.mark.trim())

export function MarkSheetForm({ sheet, onSaved }: MarkSheetFormProps) {
  const { t } = useI18n()
  const save = useApiAction()
  const [done, setDone] = useState(false)
  const [historyFor, setHistoryFor] = useState<string | null>(null)
  // Server errors for rows arrive as `records.<index>.mark`, indexed into the rows sent.
  const [sentIds, setSentIds] = useState<string[]>([])
  const corrections = useCorrections(savedRows(sheet.students))
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(sheet.students.map((s) => [s.id, asEntry(corrections.saved[s.id].values)])),
  )

  const max = sheet.exam_period.max_mark
  const editable = sheet.students.filter((s) => s.editable)
  const problems = Object.fromEntries(
    sheet.students.map((s) => [s.id, entries[s.id].notAssessed ? null : markProblem(entries[s.id].mark, max, t)]),
  )
  const hasProblems = editable.some((s) => problems[s.id])
  const marked = sheet.students.filter((s) => entries[s.id].notAssessed || entries[s.id].mark.trim() !== '').length

  const changed = (id: string) => {
    const saved = corrections.saved[id].values
    return (
      markOf(entries[id]) !== (saved?.mark ?? null) ||
      entries[id].notAssessed !== (saved?.not_assessed ?? false) ||
      (entries[id].comment.trim() || null) !== (saved?.comment ?? null)
    )
  }
  // Locked students are left out, and so are rows the user did not change:
  // someone else's change to another row is never overwritten.
  const toSend = editable.filter((s) => changed(s.id))
  const reasonNeeded = toSend.some((s) => corrections.saved[s.id].needsReason)
  const conflictCount = Object.keys(corrections.conflicts).length

  const describe: Describe<MarkValues> = (values) => {
    if (!values) return t('corrections.value.none')
    const mark = values.not_assessed
      ? t('report.notAssessed')
      : values.mark === null
        ? t('corrections.value.noMark')
        : String(values.mark)
    return values.comment ? t('corrections.value.withNote', { value: mark, note: values.comment }) : mark
  }

  function update(studentId: string, change: Partial<Entry>) {
    setDone(false)
    setEntries((current) => ({ ...current, [studentId]: { ...current[studentId], ...change } }))
  }

  /** Take what someone else saved instead of this user's entry. */
  function takeSaved(studentId: string) {
    update(studentId, asEntry(corrections.conflicts[studentId].current))
    corrections.resolve(studentId)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (hasProblems || toSend.length === 0 || (reasonNeeded && !corrections.reason.trim())) return

    setSentIds(toSend.map((s) => s.id))
    const result = await save.run<{ data: MarkSheet }>(
      'POST',
      '/results/bulk',
      {
        section_id: sheet.section.id,
        subject_id: sheet.subject.id,
        exam_period_id: sheet.exam_period.id,
        ...(reasonNeeded ? { reason: corrections.reason.trim() } : {}),
        records: toSend.map((s) => ({
          student_id: s.id,
          mark: markOf(entries[s.id]),
          not_assessed: entries[s.id].notAssessed,
          comment: entries[s.id].comment.trim() || null,
          version: corrections.saved[s.id].version,
        })),
      },
      corrections.handleConflict,
    )
    if (result) {
      corrections.accept(savedRows(result.data.data.students))
      setDone(true)
      await onSaved()
    }
  }

  if (sheet.students.length === 0) {
    return <p className="text-neutral-600">{t('common.noStudentsEnrolled')}</p>
  }

  const serverRowError = (studentId: string) => {
    const index = sentIds.indexOf(studentId)
    return index === -1 ? null : (save.fieldErrors[`records.${index}.mark`]?.[0] ?? null)
  }
  const otherErrors = Object.entries(save.fieldErrors).filter(
    ([key]) => key !== 'reason' && !/^records\.\d+\.mark$/.test(key),
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <p className="text-sm text-neutral-600">{t('marks.summary', { marked, total: sheet.students.length, max })}</p>
      {editable.length < sheet.students.length && (
        <p className="rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-900">
          {t(sheet.year_closed ? 'marks.yearClosed' : 'marks.locked')}
        </p>
      )}

      <ConflictBanner count={conflictCount} race={corrections.race} />

      {/* On a phone each student is a card: name, mark, comment and report, one under the other. */}
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm max-sm:block">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 max-sm:sr-only">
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
          <tbody className="divide-y divide-neutral-100 max-sm:block">
            {sheet.students.map((student) => {
              const entry = entries[student.id]
              const error = problems[student.id] ?? serverRowError(student.id)
              const errorId = `mark-error-${student.id}`
              const conflict = corrections.conflicts[student.id]
              return (
                <Fragment key={student.id}>
                  <tr className={`align-top max-sm:block max-sm:px-4 max-sm:py-3 ${conflict ? 'bg-warning-50/60' : ''}`}>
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
                    <td data-label={t('marks.markHeader', { max })} className="px-4 py-2 max-sm:block max-sm:px-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-xs max-sm:before:text-neutral-600 max-sm:before:content-[attr(data-label)]">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={t('marks.markAria', { name: student.name })}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? errorId : undefined}
                        value={entry.mark}
                        disabled={!student.editable || entry.notAssessed}
                        onChange={(e) => update(student.id, { mark: e.target.value })}
                        className="w-24 rounded-md border border-neutral-300 px-2 py-1 focus:border-primary-600 focus:outline-none disabled:bg-neutral-50 aria-invalid:border-danger-600 max-sm:py-2"
                      />
                      <label className="mt-1 flex items-center gap-1.5 text-xs text-neutral-700">
                        <input
                          type="checkbox"
                          aria-label={t('marks.notAssessedAria', { name: student.name })}
                          checked={entry.notAssessed}
                          disabled={!student.editable}
                          // Ticking clears the mark: a student is either marked or not assessed.
                          onChange={(e) => update(student.id, { notAssessed: e.target.checked, mark: '' })}
                          className="h-3.5 w-3.5 rounded border-neutral-300 text-primary-700 focus:ring-primary-600"
                        />
                        {t('marks.notAssessed')}
                      </label>
                      {error && (
                        <p id={errorId} className="mt-1 text-xs text-danger-700">
                          {error}
                        </p>
                      )}
                      {conflict && (
                        <ConflictNote conflict={conflict} describe={describe} onUseSaved={() => takeSaved(student.id)} />
                      )}
                    </td>
                    <td data-label={t('common.comment')} className="px-4 py-2 max-sm:block max-sm:px-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-xs max-sm:before:text-neutral-600 max-sm:before:content-[attr(data-label)]">
                      <textarea
                        aria-label={t('marks.commentAria', { name: student.name })}
                        value={entry.comment}
                        maxLength={1000}
                        rows={1}
                        disabled={!student.editable}
                        onChange={(e) => update(student.id, { comment: e.target.value })}
                        className="w-full min-w-48 rounded-md border border-neutral-300 px-2 py-1 focus:border-primary-600 focus:outline-none disabled:bg-neutral-50 max-sm:min-w-0 max-sm:py-2"
                      />
                    </td>
                    <td
                      data-label={t('marks.report')}
                      className="px-4 py-2 max-sm:flex max-sm:items-center max-sm:gap-3 max-sm:px-0 max-sm:pb-0 max-sm:before:text-xs max-sm:before:text-neutral-600 max-sm:before:content-[attr(data-label)]"
                    >
                      <ReportStatusBadge status={student.report_status} />
                    </td>
                  </tr>
                  {historyFor === student.id && (
                    <tr className="max-sm:block">
                      <td colSpan={4} className="bg-neutral-50 px-4 py-3 max-sm:block">
                        <RecordHistory
                          path={`/results/history?section_id=${sheet.section.id}&subject_id=${sheet.subject.id}&exam_period_id=${sheet.exam_period.id}&student_id=${student.id}`}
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

      {editable.length > 0 && (reasonNeeded || save.fieldErrors.reason) && (
        <ReasonField value={corrections.reason} onChange={corrections.setReason} errors={save.fieldErrors.reason} />
      )}

      <ErrorBanner message={save.error ?? otherErrors[0]?.[1][0] ?? null} />
      {done && (
        <p role="status" className="text-sm font-medium text-primary-800">
          {t('marks.saved')}
        </p>
      )}

      {editable.length > 0 && (
        <PrimaryButton type="submit" disabled={save.submitting || hasProblems || toSend.length === 0}>
          {save.submitting ? t('common.saving') : t('marks.save')}
        </PrimaryButton>
      )}
    </form>
  )
}
