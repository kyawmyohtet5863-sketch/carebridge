import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { SchoolClass } from '../../types/academic'

const emptyForm = { name: '', grade_level: '' }

export function ClassesPage() {
  const { t } = useI18n()
  const classes = useCollection<SchoolClass>('/classes')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/classes', { name: form.name, grade_level: Number(form.grade_level) })) {
      setForm(emptyForm)
      await classes.reload()
    }
  }

  async function handleDelete(schoolClass: SchoolClass) {
    if (!window.confirm(t('common.deleteConfirm', { name: schoolClass.name }))) return
    if (await remove.run('DELETE', `/classes/${schoolClass.id}`)) await classes.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.classes')}</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-3">
        <TextField
          label={t('common.name')}
          placeholder={t('classes.nameHint')}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label={t('classes.gradeLevel')}
          type="number"
          min={1}
          max={12}
          required
          value={form.grade_level}
          onChange={(e) => setForm({ ...form, grade_level: e.target.value })}
          errors={save.fieldErrors.grade_level}
        />
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('classes.add')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-3">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={classes.error ?? remove.error} />
      <DataTable
        rows={classes.items}
        loading={classes.loading}
        rowKey={(c) => c.id}
        emptyMessage={t('classes.empty')}
        columns={[
          { header: t('classes.gradeLevel'), cell: (c) => c.grade_level },
          { header: t('common.name'), cell: (c) => c.name },
          {
            header: t('common.actions'),
            cell: (c) => (
              <DangerButton
                onClick={() => handleDelete(c)}
                disabled={remove.submitting}
                aria-label={t('common.deleteAria', { name: c.name })}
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
