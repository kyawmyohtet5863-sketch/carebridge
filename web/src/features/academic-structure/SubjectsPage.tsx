import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Subject } from '../../types/academic'

const emptyForm = { code: '', name: '' }

export function SubjectsPage() {
  const { t } = useI18n()
  const subjects = useCollection<Subject>('/subjects')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (await save.run('POST', '/subjects', form)) {
      setForm(emptyForm)
      await subjects.reload()
    }
  }

  async function handleDelete(subject: Subject) {
    if (!window.confirm(t('common.deleteConfirm', { name: subject.name }))) return
    if (await remove.run('DELETE', `/subjects/${subject.id}`)) await subjects.reload()
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.subjects')}</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-3">
        <TextField
          label={t('subjects.code')}
          placeholder="HIST"
          required
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          errors={save.fieldErrors.code}
        />
        <TextField
          label={t('common.name')}
          placeholder={t('subjects.nameHint')}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('subjects.add')}
          </PrimaryButton>
        </div>
        <div className="sm:col-span-3">
          <ErrorBanner message={save.error} />
        </div>
      </form>

      <ErrorBanner message={subjects.error ?? remove.error} />
      <DataTable
        rows={subjects.items}
        loading={subjects.loading}
        rowKey={(s) => s.id}
        emptyMessage={t('subjects.empty')}
        columns={[
          { header: t('subjects.code'), cell: (s) => <span className="font-mono">{s.code}</span> },
          { header: t('common.name'), cell: (s) => s.name },
          {
            header: t('common.actions'),
            cell: (s) => (
              <DangerButton
                onClick={() => handleDelete(s)}
                disabled={remove.submitting}
                aria-label={t('common.deleteAria', { name: s.name })}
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
