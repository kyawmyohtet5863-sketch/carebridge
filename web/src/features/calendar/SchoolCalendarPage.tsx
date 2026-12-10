import { type FormEvent, useState } from 'react'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { SchoolCalendar, SchoolClosure } from '../../types/calendar'
import { dateRange } from './dateRange'

/** 2024-01-01 was a Monday: ISO weekday n is that date plus n - 1 days. */
const weekdays = [1, 2, 3, 4, 5, 6, 7]
const weekdayDate = (day: number) => `2024-01-0${day}T00:00:00`

const emptyClosure = { name: '', starts_on: '', ends_on: '' }

/**
 * /admin/settings/calendar: which days are not school days (planning report
 * v1.1, section 6), so a holiday never looks like missing attendance.
 */
export function SchoolCalendarPage() {
  const { t } = useI18n()
  const calendar = useResource<SchoolCalendar>('/calendar')

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.calendar')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t('calendar.intro')}</p>
      </div>
      <ErrorBanner message={calendar.error} />
      {calendar.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        calendar.data && (
          <>
            {/* Keyed so the boxes start again from what was saved. */}
            <WeeklyDaysOff key={calendar.data.weekly_days_off.join()} saved={calendar.data.weekly_days_off} onSaved={calendar.reload} />
            <Closures closures={calendar.data.closures} onChanged={calendar.reload} />
          </>
        )
      )}
    </section>
  )
}

function WeeklyDaysOff({ saved, onSaved }: { saved: number[]; onSaved: () => Promise<void> }) {
  const { t, formatDate } = useI18n()
  const action = useApiAction()
  const [days, setDays] = useState(saved)
  const changed = days.join() !== saved.join()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await action.run('PUT', '/calendar/weekly-days-off', { days })) await onSaved()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-neutral-200 bg-white p-5">
      <fieldset>
        <legend className="text-lg font-semibold text-neutral-900">{t('calendar.weekly')}</legend>
        <p className="mt-1 text-sm text-neutral-600">{t('calendar.weeklyIntro')}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {weekdays.map((day) => (
            <label key={day} className="flex items-center gap-2 text-neutral-800">
              <input
                type="checkbox"
                checked={days.includes(day)}
                onChange={(e) =>
                  setDays(e.target.checked ? [...days, day].sort() : days.filter((d) => d !== day))
                }
              />
              {formatDate(weekdayDate(day), { weekday: 'long' })}
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorBanner message={action.error ?? action.fieldErrors.days?.[0] ?? null} />
      <PrimaryButton type="submit" disabled={!changed || action.submitting || days.length === 7}>
        {t('calendar.saveWeekly')}
      </PrimaryButton>
      {days.length === 7 && <p className="text-sm text-warning-800">{t('calendar.needOneDay')}</p>}
    </form>
  )
}

function Closures({ closures, onChanged }: { closures: SchoolClosure[]; onChanged: () => Promise<void> }) {
  const { t, formatDate } = useI18n()
  const add = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyClosure)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await add.run('POST', '/calendar/closures', form)) {
      setForm(emptyClosure)
      await onChanged()
    }
  }

  async function handleDelete(closure: SchoolClosure) {
    if (!window.confirm(t('calendar.deleteConfirm', { name: closure.name }))) return
    if (await remove.run('DELETE', `/calendar/closures/${closure.id}`)) await onChanged()
  }

  return (
    <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">{t('calendar.closures')}</h2>
        <p className="mt-1 text-sm text-neutral-600">{t('calendar.closuresIntro')}</p>
      </div>
      <ErrorBanner message={remove.error} />
      {closures.length === 0 ? (
        <p className="text-neutral-600">{t('calendar.noClosures')}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-md border border-neutral-200">
          {closures.map((closure) => (
            <li key={closure.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
              <div>
                <p className="font-medium text-neutral-900">{closure.name}</p>
                <p className="text-sm text-neutral-600">{dateRange(closure, formatDate)}</p>
              </div>
              <DangerButton
                onClick={() => handleDelete(closure)}
                disabled={remove.submitting}
                aria-label={t('calendar.deleteAria', { name: closure.name })}
              >
                {t('common.delete')}
              </DangerButton>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <TextField
          label={t('calendar.name')}
          required
          maxLength={100}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={add.fieldErrors.name}
        />
        <TextField
          label={t('calendar.from')}
          type="date"
          required
          value={form.starts_on}
          onChange={(e) => setForm({ ...form, starts_on: e.target.value, ends_on: form.ends_on || e.target.value })}
          errors={add.fieldErrors.starts_on}
        />
        <TextField
          label={t('calendar.to')}
          type="date"
          required
          min={form.starts_on || undefined}
          value={form.ends_on}
          onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
          errors={add.fieldErrors.ends_on}
        />
        <PrimaryButton type="submit" disabled={add.submitting}>
          {t('calendar.add')}
        </PrimaryButton>
      </form>
      <ErrorBanner message={add.error} />
    </div>
  )
}
