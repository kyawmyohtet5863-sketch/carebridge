import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { AcademicYear, SchoolClass, Section } from '../../types/academic'

const emptyForm = { class_id: '', academic_year_id: '', name: '' }

export function SectionsPage() {
  const { t } = useI18n()
  const sections = useCollection<Section>('/sections')
  const classes = useCollection<SchoolClass>('/classes')
  const years = useCollection<AcademicYear>('/academic-years')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  // Default the year to the current one once the list has loaded.
  const currentYearId = years.items.find((y) => y.is_current)?.id
  const selectedYear = form.academic_year_id || (currentYearId ? String(currentYearId) : '')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const body = { class_id: Number(form.class_id), academic_year_id: Number(selectedYear), name: form.name }
    if (await save.run('POST', '/sections', body)) {
      setForm({ ...emptyForm, class_id: form.class_id, academic_year_id: form.academic_year_id })
      await sections.reload()
    }
  }

  async function handleDelete(section: Section) {
    const label = `${section.class.name} ${section.name} (${section.academic_year.name})`
    if (!window.confirm(t('sections.deleteConfirm', { name: label }))) return
    if (await remove.run('DELETE', `/sections/${section.id}`)) await sections.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.sections')}</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-4">
        <SelectField
          label={t('common.academicYear')}
          required
          value={selectedYear}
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
        <SelectField
          label={t('common.class')}
          required
          value={form.class_id}
          onChange={(e) => setForm({ ...form, class_id: e.target.value })}
          errors={save.fieldErrors.class_id}
        >
          <option value="">{t('common.select')}</option>
          {classes.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('sections.name')}
          placeholder="B"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('sections.add')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-4">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={sections.error ?? remove.error} />
      <DataTable
        rows={sections.items}
        loading={sections.loading}
        rowKey={(s) => s.id}
        emptyMessage={t('sections.empty')}
        columns={[
          { header: t('common.academicYear'), cell: (s) => s.academic_year.name },
          { header: t('common.class'), cell: (s) => s.class.name },
          { header: t('common.section'), cell: (s) => s.name },
          {
            header: t('common.actions'),
            cell: (s) => (
              <DangerButton
                onClick={() => handleDelete(s)}
                disabled={remove.submitting}
                aria-label={t('common.deleteAria', { name: `${s.class.name} ${s.name}` })}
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
