import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ErrorBanner, SelectField, TextField } from '../../components/Form'
import { DataTable } from '../../components/DataTable'
import { type ResourceState, useResource } from '../../hooks/useResource'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Section } from '../../types/academic'
import type { Teacher } from '../../types/people'
import type { DayTimetable, TeacherTimetable } from '../../types/timetable'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAccess } from '../auth/useAccess'
import { dayLabel } from '../calendar/weekday'
import { SectionWeek } from './SectionWeek'
import { TeacherWeek } from './TeacherWeek'

const views = ['class', 'teacher', 'day'] as const
type View = (typeof views)[number]

/**
 * /admin/timetable: plan each class's week, and see who teaches when, by
 * teacher (`?view=teacher&teacher=`) or by day (`?view=day&date=`).
 */
export function TimetablePage() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const view: View = views.find((v) => v === params.get('view')) ?? 'class'
  const set = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.timetable')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t('timetable.intro')}</p>
      </div>
      <div className="grid gap-4 sm:max-w-xl sm:grid-cols-2">
        <SelectField label={t('timetable.show')} value={view} onChange={(e) => set('view', e.target.value)}>
          {views.map((v) => (
            <option key={v} value={v}>
              {t(`timetable.view.${v}`)}
            </option>
          ))}
        </SelectField>
        {view === 'class' && <SectionPicker value={params.get('section') ?? ''} onChange={(id) => set('section', id)} />}
        {view === 'teacher' && <TeacherPicker value={params.get('teacher') ?? ''} onChange={(id) => set('teacher', id)} />}
      </div>

      {view === 'class' && params.get('section') && <SectionWeek key={params.get('section')} sectionId={Number(params.get('section'))} />}
      {view === 'teacher' && params.get('teacher') && <ByTeacher key={params.get('teacher')} teacherId={params.get('teacher')!} />}
      {view === 'day' && <ByDay date={params.get('date') ?? ''} onDate={(date) => set('date', date)} />}
    </section>
  )
}

interface PickerProps {
  value: string
  onChange: (id: string) => void
}

function SectionPicker({ value, onChange }: PickerProps) {
  const { t } = useI18n()
  const sections = useCollection<Section>('/sections')
  const allowed = useAccess().sectionsFor(sections.items, 'assignments.manage')
  return (
    <div>
      <SelectField label={t('common.section')} value={allowed.length ? value : ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('common.select')}</option>
        {allowed.map((s) => (
          <option key={s.id} value={s.id}>
            {sectionLabel(s)}
          </option>
        ))}
      </SelectField>
      <ErrorBanner message={sections.error} />
    </div>
  )
}

function TeacherPicker({ value, onChange }: PickerProps) {
  const { t } = useI18n()
  const teachers = useCollection<Teacher>('/teachers')
  return (
    <div>
      <SelectField label={t('common.teacher')} value={teachers.items.length ? value : ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('common.select')}</option>
        {teachers.items.map((teacher) => (
          <option key={teacher.id} value={teacher.id}>
            {teacher.name}
          </option>
        ))}
      </SelectField>
      <ErrorBanner message={teachers.error} />
    </div>
  )
}

/** Loading and errors, then the data. */
function Loaded<T>({ resource, children }: { resource: ResourceState<T>; children: (data: T) => ReactNode }) {
  const { t } = useI18n()
  if (resource.error) return <ErrorBanner message={resource.error} />
  if (resource.loading || !resource.data) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  return children(resource.data)
}

function LimitedNote({ show }: { show: boolean }) {
  const { t } = useI18n()
  return show ? <p className="text-sm text-neutral-600">{t('timetable.limited')}</p> : null
}

function ByTeacher({ teacherId }: { teacherId: string }) {
  const { t } = useI18n()
  const week = useResource<TeacherTimetable>(`/timetable/teachers/${teacherId}`)
  return (
    <Loaded resource={week}>
      {(data) => (
        <div className="space-y-3">
          <LimitedNote show={data.limited} />
          {data.lessons.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">
              {t('timetable.noTeacherLessons', { name: data.teacher.name })}
            </p>
          ) : (
            <TeacherWeek caption={t('timetable.weekOf', { name: data.teacher.name })} week={data} />
          )}
        </div>
      )}
    </Loaded>
  )
}

function ByDay({ date, onDate }: { date: string; onDate: (date: string) => void }) {
  const { t, formatDate } = useI18n()
  const day = useResource<DayTimetable>(date ? `/timetable/day?date=${date}` : '/timetable/day')
  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <TextField
          label={t('common.date')}
          type="date"
          value={date || day.data?.date || ''}
          onChange={(e) => e.target.value && onDate(e.target.value)}
        />
      </div>
      <Loaded resource={day}>
        {(data) => {
          const period = (id: number) => data.periods.find((p) => p.id === id)
          return (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-neutral-900">
                {dayLabel(data.date, t, formatDate)}
              </h2>
              <LimitedNote show={data.limited} />
              {data.day_off ? (
                <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">
                  {data.day_off.name ? t('timetable.closed', { name: data.day_off.name }) : t('timetable.weeklyDayOff')}
                </p>
              ) : (
                <DataTable
                  rows={data.lessons}
                  rowKey={(l) => l.id}
                  emptyMessage={t('timetable.noDayLessons')}
                  columns={[
                    {
                      header: t('timetable.time'),
                      cell: (l) => {
                        const p = period(l.lesson_period_id)
                        return p && `${p.name}, ${p.starts_at}–${p.ends_at}`
                      },
                    },
                    { header: t('common.class'), cell: (l) => `${l.section.class.name} ${l.section.name}` },
                    { header: t('common.subject'), cell: (l) => l.subject.name },
                    {
                      header: t('common.teacher'),
                      cell: (l) => {
                        if (l.needs_teacher) return <span className="font-medium text-warning-800">{t('timetable.needsTeacher')}</span>
                        if (!l.away) return l.teacher.name
                        return (
                          <>
                            {t('absences.isAway', { name: l.teacher.name })}{' '}
                            <Link
                              to={`/admin/absences/${l.away.absence_id}`}
                              className={`block font-medium underline ${l.away.cover || l.away.cancelled ? 'text-primary-700' : 'text-warning-800'}`}
                            >
                              {l.away.cover
                                ? t('absences.coveredBy', { name: l.away.cover.name })
                                : t(l.away.cancelled ? 'absences.cancelled' : 'absences.needsCover')}
                            </Link>
                          </>
                        )
                      },
                    },
                  ]}
                />
              )}
            </div>
          )
        }}
      </Loaded>
    </div>
  )
}
