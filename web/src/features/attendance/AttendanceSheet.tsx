import { useState } from 'react'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { AttendanceRegister } from '../../types/attendance'
import { RegisterForm } from './RegisterForm'

interface AttendanceSheetProps {
  sectionId: number
  /** Open on this date instead of today, e.g. from the teacher's Today list. */
  initialDate?: string | null
  /** Covering a lesson opens today's register only, so there is no date to choose. */
  todayOnly?: boolean
}

/**
 * Date picker plus the register for one section. Opens on "today" as the
 * server defines it (the school's timezone).
 */
export function AttendanceSheet({ sectionId, initialDate = null, todayOnly = false }: AttendanceSheetProps) {
  const { t } = useI18n()
  const [date, setDate] = useState<string | null>(initialDate)
  const path = `/attendance?section_id=${sectionId}${date ? `&date=${date}` : ''}`
  const register = useResource<AttendanceRegister>(path)
  // After a date change the previous day's register is still in memory until
  // the new one arrives. Never show it under the new date, or edits could be
  // saved to the wrong day.
  const waitingForDate = date !== null && register.data !== null && register.data.date !== date

  return (
    <div className="space-y-4">
      {!todayOnly && (
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="attendance-date" className="text-sm font-medium text-neutral-700">
              {t('common.date')}
            </label>
            <input
              id="attendance-date"
              type="date"
              max={register.data?.today}
              value={date ?? register.data?.date ?? ''}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="mt-1 block rounded-md border border-neutral-300 bg-white px-3 py-2 focus:border-primary-600 focus:outline-none"
            />
          </div>
        </div>
      )}

      {(register.loading && !register.data) || (waitingForDate && !register.error) ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : register.error && (!register.data || waitingForDate) ? (
        <ErrorBanner message={register.error} />
      ) : register.data ? (
        // Re-create the form for each section and date so unsaved choices never carry over.
        <RegisterForm
          key={`${sectionId}-${register.data.date}`}
          register={register.data}
          onSaved={register.reload}
        />
      ) : null}
    </div>
  )
}
