import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { LessonPeriod, SectionTimetable } from '../../types/timetable'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAccess } from '../auth/useAccess'
import { weekdayKey } from '../calendar/weekday'
import { TimetableGrid } from './TimetableGrid'

/** One class's week. Choosing a lesson in a slot saves it at once. */
export function SectionWeek({ sectionId }: { sectionId: number }) {
  const { t } = useI18n()
  const mayChangeTimes = useAccess().can('settings.academic')
  const timetable = useResource<SectionTimetable>(`/timetable/sections/${sectionId}`)
  const save = useApiAction()
  // The slot saved last, so its message shows beside it.
  const [lastSlot, setLastSlot] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  // Only the newest choice may say "Saved.": an earlier one can finish late.
  const newest = useRef(0)

  if (timetable.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  const data = timetable.data
  if (!data) return <ErrorBanner message={timetable.error} />

  if (data.periods.length === 0) {
    return (
      <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">
        {t('timetable.noPeriods')}{' '}
        {mayChangeTimes && (
          <Link to="/admin/settings/lesson-times" className="text-primary-700 underline">
            {t('timetable.setPeriods')}
          </Link>
        )}
      </p>
    )
  }

  const lessonAt = (day: number, period: LessonPeriod) =>
    data.lessons.find((l) => l.weekday === day && l.lesson_period_id === period.id)

  async function setSlot(day: number, period: LessonPeriod, assignmentId: string) {
    setLastSlot(`${day}-${period.id}`)
    setSaved(false)
    const turn = ++newest.current
    const ok = await save.run('PUT', `/timetable/sections/${sectionId}/slot`, {
      weekday: day,
      lesson_period_id: period.id,
      assignment_id: assignmentId ? Number(assignmentId) : null,
      seen_assignment_id: lessonAt(day, period)?.assignment_id ?? null,
    })
    // After a refusal too: someone else may have changed the slot.
    await timetable.reload()
    if (ok && turn === newest.current) setSaved(true)
  }

  const slotError = save.error ?? Object.values(save.fieldErrors)[0]?.[0] ?? null

  return (
    <div className="space-y-3">
      <ErrorBanner message={timetable.error} />
      {!data.editable && <p className="text-sm text-neutral-600">{t('timetable.closedYear')}</p>}
      {data.editable && data.assignments.length === 0 && (
        <p className="text-sm text-warning-800">
          {t('timetable.noAssignments')}{' '}
          <Link to="/admin/assignments" className="text-primary-700 underline">
            {t('nav.assignments')}
          </Link>
        </p>
      )}
      <TimetableGrid
        caption={t('timetable.weekOf', { name: sectionLabel(data.section) })}
        weekdays={data.weekdays}
        periods={data.periods}
        cell={(day, period) => {
          const lesson = lessonAt(day, period)
          const key = `${day}-${period.id}`
          const error = key === lastSlot ? slotError : null
          const needsTeacher = lesson?.needs_teacher && <span className="block text-xs text-warning-800">{t('timetable.needsTeacher')}</span>
          if (!data.editable) {
            if (!lesson) return <span className="text-neutral-500">—</span>
            return (
              <>
                <span className="font-medium text-neutral-900">{lesson.subject.name}</span>
                <span className="block text-neutral-700">{lesson.teacher.name}</span>
              </>
            )
          }
          return (
            <>
              <select
                aria-label={t('timetable.slotAria', {
                  day: t(weekdayKey(day)),
                  period: period.name,
                })}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `slot-${key}` : undefined}
                value={lesson?.assignment_id ?? ''}
                onChange={(e) => void setSlot(day, period, e.target.value)}
                className="w-full min-w-28 rounded-md border border-neutral-300 bg-white px-2 py-1.5 focus:border-primary-600 focus:outline-none"
              >
                <option value="">{t('timetable.free')}</option>
                {lesson?.needs_teacher && (
                  <option value={lesson.assignment_id}>
                    {lesson.subject.name} · {lesson.teacher.name}
                  </option>
                )}
                {data.assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.subject.name} · {a.teacher?.name}
                  </option>
                ))}
              </select>
              {lesson && <span className="mt-1 block text-xs text-neutral-700">{lesson.teacher.name}</span>}
              {needsTeacher}
              {error && (
                <p id={`slot-${key}`} role="alert" className="mt-1 text-xs text-danger-700">
                  {error}
                </p>
              )}
            </>
          )
        }}
      />
      {saved && (
        <p role="status" className="text-sm text-primary-800">
          {t('common.saved')}
        </p>
      )}
    </div>
  )
}
