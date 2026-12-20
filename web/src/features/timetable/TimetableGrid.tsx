import type { ReactNode } from 'react'
import { useI18n } from '../../i18n/I18nContext'
import type { LessonPeriod } from '../../types/timetable'
import { weekdayKey } from '../calendar/weekday'

interface TimetableGridProps {
  caption: string
  weekdays: number[]
  periods: LessonPeriod[]
  /** ISO weekday to mark as today. */
  today?: number
  cell: (weekday: number, period: LessonPeriod) => ReactNode
}

/** A week: lesson times down the side, school days across. Scrolls sideways on a phone. */
export function TimetableGrid({ caption, weekdays, periods, today, cell }: TimetableGridProps) {
  const { t } = useI18n()

  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('timetable.time')}
            </th>
            {weekdays.map((day) => (
              <th key={day} scope="col" className={`px-2 py-2 font-medium ${day === today ? 'text-primary-800' : ''}`}>
                {t(weekdayKey(day))}
                {day === today && <span className="block text-xs">{t('timetable.today')}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {periods.map((period) => (
            <tr key={period.id} className="align-top">
              <th scope="row" className="whitespace-nowrap px-3 py-2 font-medium text-neutral-900">
                {period.name}
                <span className="block text-xs font-normal text-neutral-600">
                  {period.starts_at}–{period.ends_at}
                </span>
              </th>
              {weekdays.map((day) => (
                <td key={day} className={`min-w-32 px-2 py-2 ${day === today ? 'bg-primary-50' : ''}`}>
                  {cell(day, period)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
