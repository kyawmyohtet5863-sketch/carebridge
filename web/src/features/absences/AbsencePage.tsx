import { type FormEvent, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { AbsenceDetail, LessonToCover } from '../../types/absences'
import { dateRange } from '../calendar/dateRange'
import { dayLabel } from '../calendar/weekday'

/** /admin/absences/:absenceId: the absent teacher's lessons, and who covers each. Choosing saves at once. */
export function AbsencePage() {
  const { t, formatDate } = useI18n()
  const id = Number(useParams().absenceId)
  const absence = useResource<AbsenceDetail>(`/teacher-absences/${id}`)
  const save = useApiAction()
  // The lesson saved last, so its message shows beside it.
  const [lastLesson, setLastLesson] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  // Only the newest choice may say "Saved.": an earlier one can finish late.
  const newest = useRef(0)
  const data = absence.data

  async function setCover(lesson: LessonToCover, choice: string) {
    setLastLesson(lessonKey(lesson))
    setSaved(false)
    const turn = ++newest.current
    const ok = await save.run('PUT', `/teacher-absences/${id}/cover`, {
      date: lesson.date,
      section_id: lesson.section.id,
      lesson_period_id: lesson.lesson_period_id,
      teacher_id: choice && choice !== CANCELLED ? choice : null,
      cancelled: choice === CANCELLED,
      seen_teacher_id: lesson.cover?.id ?? null,
      seen_cancelled: lesson.cancelled,
    })
    // After a refusal too: someone else may have changed the cover.
    await absence.reload()
    if (ok && turn === newest.current) setSaved(true)
  }

  const coverError = save.error ?? Object.values(save.fieldErrors)[0]?.[0] ?? null
  const days = [...new Set(data?.lessons.map((l) => l.date))]
  const waiting = data?.lessons.filter((l) => l.open && !l.cover && !l.cancelled).length ?? 0

  return (
    <section className="space-y-6">
      <div>
        <Link to="/admin/absences" className="text-sm text-primary-700 hover:underline">
          {t('absences.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
          {data ? t('absences.title', { name: data.teacher.name }) : t('nav.absences')}
        </h1>
        {data && <p className="mt-1 text-neutral-700">{dateRange(data, formatDate)}</p>}
        {data?.note && <p className="mt-1 max-w-3xl whitespace-pre-wrap text-sm text-neutral-600">{data.note}</p>}
      </div>
      <ErrorBanner message={absence.error} />
      {absence.loading && (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      )}
      {data && (
        <>
          {data.limited && <p className="text-sm text-neutral-600">{t('timetable.limited')}</p>}
          {data.lessons.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('absences.noLessons')}</p>
          ) : (
            <div className="space-y-1">
              <p className={waiting > 0 ? 'font-medium text-warning-800' : 'text-neutral-700'}>
                {waiting === 0
                  ? t('absences.allCovered')
                  : waiting === 1
                    ? t('absences.waiting.one')
                    : t('absences.waiting.other', { count: waiting })}
              </p>
              <p className="max-w-3xl text-sm text-neutral-600">{t('absences.coverHint')}</p>
            </div>
          )}
          {days.map((date) => (
            <div key={date} className="space-y-2">
              <h2 id={`day-${date}`} className="text-lg font-semibold text-neutral-900">
                {dayLabel(date, t, formatDate)}
              </h2>
              <ul aria-labelledby={`day-${date}`} className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
                {data.lessons
                  .filter((l) => l.date === date)
                  .map((lesson) => (
                    <LessonRow
                      key={lessonKey(lesson)}
                      lesson={lesson}
                      absence={data}
                      error={lessonKey(lesson) === lastLesson ? coverError : null}
                      saved={saved && lessonKey(lesson) === lastLesson}
                      onChoose={(choice) => void setCover(lesson, choice)}
                    />
                  ))}
              </ul>
            </div>
          ))}
          {data.editable && <ChangeAbsence absence={data} onChanged={absence.reload} />}
        </>
      )}
    </section>
  )
}

/** Chosen instead of a teacher. */
const CANCELLED = 'cancelled'

const lessonKey = (l: LessonToCover) => `${l.date}-${l.section.id}-${l.lesson_period_id}`

interface LessonRowProps {
  lesson: LessonToCover
  absence: AbsenceDetail
  error: string | null
  saved: boolean
  onChoose: (choice: string) => void
}

function LessonRow({ lesson, absence, error, saved, onChoose }: LessonRowProps) {
  const { t } = useI18n()
  const period = absence.periods.find((p) => p.id === lesson.lesson_period_id)
  const className = `${lesson.section.class.name} ${lesson.section.name}`
  const errorId = `cover-${lessonKey(lesson)}`

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <p className="font-medium text-neutral-900">
          {className} · {lesson.subject.name}
        </p>
        <p className="text-sm text-neutral-600">{period && `${period.name}, ${period.starts_at}–${period.ends_at}`}</p>
      </div>
      <div className="w-full sm:w-80">
        {!lesson.open ? (
          <p className="text-sm text-neutral-700">
            {lesson.cover
              ? t('absences.coveredBy', { name: lesson.cover.name })
              : t(lesson.cancelled ? 'absences.cancelled' : 'absences.wasNotCovered')}
          </p>
        ) : (
          <select
            aria-label={t('absences.coverAria', { class: className, period: period?.name ?? '' })}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            value={lesson.cancelled ? CANCELLED : (lesson.cover?.id ?? '')}
            onChange={(e) => onChoose(e.target.value)}
            className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 focus:border-primary-600 focus:outline-none"
          >
            <option value="">{t('absences.nobodyYet')}</option>
            {lesson.free.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.knows ? t(`absences.knows.${teacher.knows}`, { name: teacher.name }) : teacher.name}
              </option>
            ))}
            <option value={CANCELLED}>{t('absences.cancelLesson')}</option>
          </select>
        )}
        {lesson.open && !lesson.cancelled && lesson.free.length === 0 && (
          <p className="mt-1 text-sm text-warning-800">{t('absences.nobodyFree')}</p>
        )}
        {error && (
          <p id={errorId} role="alert" className="mt-1 text-sm text-danger-700">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="mt-1 text-sm text-primary-800">
            {t('common.saved')}
          </p>
        )}
      </div>
    </li>
  )
}

/** The teacher is back on another day, or is not away after all. */
function ChangeAbsence({ absence, onChanged }: { absence: AbsenceDetail; onChanged: () => Promise<void> }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const change = useApiAction()
  const remove = useApiAction()
  const [endsOn, setEndsOn] = useState(absence.ends_on)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await change.run('PATCH', `/teacher-absences/${absence.id}`, { ends_on: endsOn })) await onChanged()
  }

  async function handleRemove() {
    if (!window.confirm(t('absences.removeConfirm', { name: absence.teacher.name }))) return
    if (await remove.run('DELETE', `/teacher-absences/${absence.id}`)) navigate('/admin/absences')
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4">
      <h2 className="text-lg font-semibold text-neutral-900">{t('absences.change')}</h2>
      <p className="text-sm text-neutral-600">{t('absences.changeHint')}</p>
      <div className="max-w-xs">
        <TextField
          label={t('absences.lastDay')}
          type="date"
          required
          min={absence.starts_on}
          value={endsOn}
          onChange={(e) => setEndsOn(e.target.value)}
          errors={change.fieldErrors.ends_on}
        />
      </div>
      <ErrorBanner message={change.error ?? remove.error} />
      <div className="flex flex-wrap items-center gap-3">
        <PrimaryButton type="submit" disabled={change.submitting || endsOn === absence.ends_on}>
          {t('absences.changeButton')}
        </PrimaryButton>
        <DangerButton onClick={() => void handleRemove()} disabled={remove.submitting}>
          {t('absences.remove')}
        </DangerButton>
      </div>
    </form>
  )
}
