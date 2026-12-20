import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, SelectField, TextAreaField, TextField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Absence, AbsenceDetail } from '../../types/absences'
import type { Teacher } from '../../types/people'
import { useAccess } from '../auth/useAccess'
import { dateRange } from '../calendar/dateRange'

/** /admin/absences: which teachers are away, and how many of their lessons are covered. */
export function AbsencesPage() {
  const { t } = useI18n()
  const mayRecord = useAccess().can('assignments.manage')
  const [params, setParams] = useSearchParams()
  const when = params.get('when') === 'past' ? 'past' : 'current'

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.absences')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t('absences.intro')}</p>
      </div>
      {mayRecord && <AbsenceForm />}
      <div className="max-w-xs">
        <SelectField
          label={t('timetable.show')}
          value={when}
          onChange={(e) => setParams(e.target.value === 'past' ? { when: 'past' } : {}, { replace: true })}
        >
          <option value="current">{t('absences.current')}</option>
          <option value="past">{t('absences.past')}</option>
        </SelectField>
      </div>
      {/* A fresh list for each choice, so rows never show under the wrong one. */}
      <AbsenceList key={when} when={when} />
    </section>
  )
}

function AbsenceList({ when }: { when: 'current' | 'past' }) {
  const { t, formatDate } = useI18n()
  const [page, setPage] = useState(1)
  const absences = useCollection<Absence>(`/teacher-absences?when=${when}${page > 1 ? `&page=${page}` : ''}`)

  return (
    <div className="space-y-3">
      <ErrorBanner message={absences.error} />
      <DataTable
        rows={absences.items}
        loading={absences.loading}
        rowKey={(a) => a.id}
        emptyMessage={t(when === 'past' ? 'absences.emptyPast' : 'absences.empty')}
        columns={[
          { header: t('common.teacher'), cell: (a) => a.teacher.name },
          { header: t('absences.away'), cell: (a) => dateRange(a, formatDate) },
          {
            header: t('absences.covered'),
            cell: (a) =>
              a.lessons === 0 ? (
                t('absences.noLessonsShort')
              ) : (
                <span className={a.covered < a.lessons && when === 'current' ? 'font-medium text-warning-800' : ''}>
                  {t('absences.coveredOf', { covered: a.covered, total: a.lessons })}
                </span>
              ),
          },
          {
            header: t('common.actions'),
            cell: (a) => (
              <Link
                to={`/admin/absences/${a.id}`}
                aria-label={t('absences.openAria', { name: a.teacher.name, dates: dateRange(a, formatDate) })}
                className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-50"
              >
                {t(when === 'past' ? 'absences.open' : 'absences.plan')}
              </Link>
            ),
          },
        ]}
      />
      <Pagination meta={absences.meta} onPageChange={setPage} />
    </div>
  )
}

/** Recording an absence opens its lessons, to plan who covers them. */
function AbsenceForm() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const teachers = useCollection<Teacher>('/teachers')
  const save = useApiAction()
  const [form, setForm] = useState({ teacher_id: '', starts_on: '', ends_on: '', note: '' })

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const done = await save.run<{ data: AbsenceDetail }>('POST', '/teacher-absences', {
      ...form,
      ends_on: form.ends_on || form.starts_on,
      note: form.note.trim() || null,
    })
    if (done) navigate(`/admin/absences/${done.data.data.id}`)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
      <h2 className="text-lg font-semibold text-neutral-900">{t('absences.add')}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={t('common.teacher')}
          required
          value={form.teacher_id}
          onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
          errors={save.fieldErrors.teacher_id}
        >
          <option value="">{t('common.select')}</option>
          {teachers.items
            .filter((teacher) => teacher.is_active)
            .map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
        </SelectField>
        <TextField
          label={t('absences.firstDay')}
          type="date"
          required
          value={form.starts_on}
          onChange={(e) => setForm({ ...form, starts_on: e.target.value })}
          errors={save.fieldErrors.starts_on}
        />
        <TextField
          label={t('absences.lastDayOptional')}
          type="date"
          min={form.starts_on || undefined}
          value={form.ends_on}
          onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
          errors={save.fieldErrors.ends_on}
        />
      </div>
      <TextAreaField
        label={t('absences.noteOptional')}
        hint={t('absences.noteHint')}
        rows={2}
        maxLength={500}
        value={form.note}
        onChange={(e) => setForm({ ...form, note: e.target.value })}
        errors={save.fieldErrors.note}
      />
      <ErrorBanner message={teachers.error ?? save.error} />
      <PrimaryButton type="submit" disabled={save.submitting}>
        {t('absences.addButton')}
      </PrimaryButton>
    </form>
  )
}
