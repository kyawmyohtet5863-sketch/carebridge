import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { AcademicYear } from '../../types/academic'
import type { ExamPeriod } from '../../types/results'

const emptyForm = { academic_year_id: '', name: '', starts_on: '', ends_on: '', max_mark: '100' }

/** /admin/exam-periods: the periods that marks and monthly reports belong to. */
export function ExamPeriodsPage() {
  const { t } = useI18n()
  const periods = useCollection<ExamPeriod>('/exam-periods')
  const years = useCollection<AcademicYear>('/academic-years')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const created = await save.run('POST', '/exam-periods', {
      ...form,
      academic_year_id: Number(form.academic_year_id),
      max_mark: Number(form.max_mark),
    })
    if (created) {
      setForm({ ...emptyForm, academic_year_id: form.academic_year_id })
      await periods.reload()
    }
  }

  async function handleDelete(period: ExamPeriod) {
    if (!window.confirm(t('examPeriods.deleteConfirm', { name: period.name }))) return
    if (await remove.run('DELETE', `/exam-periods/${period.id}`)) await periods.reload()
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.examPeriods')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('examPeriods.intro')}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-3">
        <SelectField
          label={t('common.academicYear')}
          required
          value={form.academic_year_id}
          onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
          errors={save.fieldErrors.academic_year_id}
        >
          <option value="">{t('common.select')}</option>
          {years.items.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('common.name')}
          placeholder={t('examPeriods.nameHint')}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label={t('examPeriods.maxMark')}
          type="number"
          min="1"
          max="999.99"
          step="0.01"
          required
          value={form.max_mark}
          onChange={(e) => setForm({ ...form, max_mark: e.target.value })}
          errors={save.fieldErrors.max_mark}
        />
        <TextField
          label={t('common.startsOn')}
          type="date"
          required
          value={form.starts_on}
          onChange={(e) => setForm({ ...form, starts_on: e.target.value })}
          errors={save.fieldErrors.starts_on}
        />
        <TextField
          label={t('common.endsOn')}
          type="date"
          required
          value={form.ends_on}
          onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
          errors={save.fieldErrors.ends_on}
        />
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('examPeriods.add')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-3">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={periods.error ?? remove.error} />
      <DataTable
        rows={periods.items}
        loading={periods.loading}
        rowKey={(p) => p.id}
        emptyMessage={t('examPeriods.empty')}
        columns={[
          { header: t('common.name'), cell: (p) => p.name },
          { header: t('common.academicYear'), cell: (p) => p.academic_year?.name ?? '' },
          { header: t('examPeriods.dates'), cell: (p) => t('common.dateRange', { from: p.starts_on, to: p.ends_on }) },
          { header: t('examPeriods.maxMark'), cell: (p) => p.max_mark },
          {
            header: t('grades.column'),
            cell: (p) => (
              <Link
                to={`/admin/exam-periods/${p.id}/grades`}
                aria-label={t('grades.editAria', { name: p.name })}
                className="text-primary-700 hover:underline"
              >
                {p.grade_bands.length > 0 ? p.grade_bands.map((b) => b.grade).join(', ') : t('grades.marksOnly')}
              </Link>
            ),
          },
          {
            header: t('common.actions'),
            cell: (p) => (
              <DangerButton
                onClick={() => handleDelete(p)}
                disabled={remove.submitting}
                aria-label={t('common.deleteAria', { name: p.name })}
              >
                {t('common.delete')}
              </DangerButton>
            ),
          },
        ]}
      />
    </section>
  )
}
