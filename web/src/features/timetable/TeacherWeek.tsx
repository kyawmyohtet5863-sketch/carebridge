import { useI18n } from '../../i18n/I18nContext'
import type { LessonPeriod, TimetableLesson } from '../../types/timetable'
import { TimetableGrid } from './TimetableGrid'

interface TeacherWeekProps {
  caption: string
  week: { weekdays: number[]; periods: LessonPeriod[]; lessons: TimetableLesson[] }
  today?: number
}

/** One teacher's lessons: class and subject in each slot. Read only. */
export function TeacherWeek({ caption, week, today }: TeacherWeekProps) {
  const { t } = useI18n()

  return (
    <TimetableGrid
      caption={caption}
      weekdays={week.weekdays}
      periods={week.periods}
      today={today}
      cell={(day, period) => {
        const lesson = week.lessons.find((l) => l.weekday === day && l.lesson_period_id === period.id)
        if (!lesson) return <span className="text-neutral-500">—</span>
        return (
          <>
            <span className="font-medium text-neutral-900">
              {lesson.section.class.name} {lesson.section.name}
            </span>
            <span className="block text-neutral-700">{lesson.subject.name}</span>
            {lesson.needs_teacher && <span className="block text-xs text-warning-800">{t('timetable.needsTeacher')}</span>}
          </>
        )
      }}
    />
  )
}
