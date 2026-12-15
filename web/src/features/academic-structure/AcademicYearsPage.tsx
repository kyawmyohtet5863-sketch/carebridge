import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { AcademicYear } from '../../types/academic'

const emptyForm = { name: '', starts_on: '', ends_on: '', is_current: false }

export function AcademicYearsPage() {
  const { t } = useI18n()
  const years = useCollection<AcademicYear>('/academic-years')
  const save = useApiAction()
  const remove = useApiAction()
  const makeCurrent = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/academic-years', form)) {
      setForm(emptyForm)
      await years.reload()
    }
  }

  async function handleDelete(year: AcademicYear) {
    if (!window.confirm(t('years.deleteConfirm', { name: year.name }))) return
    if (await remove.run('DELETE', `/academic-years/${year.id}`)) await years.reload()
  }

  /** Moves every student to their class in this year, where they have one: see the intro. */
  async function handleMakeCurrent(year: AcademicYear) {
    if (!window.confirm(t('years.makeCurrentConfirm', { name: year.name }))) return
    const body = { name: year.name, starts_on: year.starts_on, ends_on: year.ends_on, is_current: true }
    if (await makeCurrent.run('PUT', `/academic-years/${year.id}`, body)) await years.reload()
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.academicYears')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('years.intro')}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-4">
        <TextField
          label={t('common.name')}
          placeholder="2027-2028"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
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
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              checked={form.is_current}
              onChange={(e) => setForm({ ...form, is_current: e.target.checked })}
            />
            {t('years.currentYear')}
          </label>
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('years.add')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={years.error ?? remove.error ?? makeCurrent.error} />
      <DataTable
        rows={years.items}
        loading={years.loading}
        rowKey={(y) => y.id}
        emptyMessage={t('years.empty')}
        columns={[
          { header: t('common.name'), cell: (y) => y.name },
          { header: t('years.starts'), cell: (y) => y.starts_on },
          { header: t('years.ends'), cell: (y) => y.ends_on },
          {
            header: t('common.status'),
            cell: (y) => (y.is_current ? <span className="font-medium text-primary-700">{t('years.current')}</span> : ''),
          },
          {
            header: t('common.actions'),
            cell: (y) => (
              <div className="flex flex-wrap gap-2">
                {!y.is_current && (
                  <button
                    type="button"
                    onClick={() => handleMakeCurrent(y)}
                    disabled={makeCurrent.submitting}
                    aria-label={t('years.makeCurrentAria', { name: y.name })}
                    className="rounded-md border border-primary-700 px-3 py-1.5 text-sm font-medium whitespace-nowrap text-primary-800 hover:bg-primary-50 disabled:opacity-60"
                  >
                    {t('years.makeCurrent')}
                  </button>
                )}
                <DangerButton
                  onClick={() => handleDelete(y)}
                  disabled={remove.submitting}
                  aria-label={t('common.deleteAria', { name: y.name })}
                >
                  {t('common.delete')}
                </DangerButton>
              </div>
            ),
          },
        ]}
      />
    </section>
  )
}
