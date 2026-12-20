import { type FormEvent, useState } from 'react'
import { DataTable } from '../../components/DataTable'
import { DangerButton, ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { LessonPeriod } from '../../types/timetable'

const emptyForm = { name: '', starts_at: '', ends_at: '' }

/** /admin/settings/lesson-times: the school's lesson times, the same every school day. */
export function LessonTimesPage() {
  const { t } = useI18n()
  const periods = useCollection<LessonPeriod>('/lesson-periods')
  const save = useApiAction()
  const remove = useApiAction()
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState<LessonPeriod | null>(null)

  function stopEditing() {
    setEditing(null)
    setForm(emptyForm)
    save.reset()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const done = editing
      ? await save.run('PUT', `/lesson-periods/${editing.id}`, form)
      : await save.run('POST', '/lesson-periods', form)
    if (done) {
      stopEditing()
      await periods.reload()
    }
  }

  async function handleDelete(period: LessonPeriod) {
    if (!window.confirm(t('common.deleteConfirm', { name: period.name }))) return
    if (await remove.run('DELETE', `/lesson-periods/${period.id}`)) {
      if (editing?.id === period.id) stopEditing()
      await periods.reload()
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.lessonTimes')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t('lessonTimes.intro')}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-neutral-900">
          {editing ? t('lessonTimes.change', { name: editing.name }) : t('lessonTimes.add')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label={t('common.name')}
            placeholder={t('lessonTimes.nameHint')}
            required
            maxLength={50}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            errors={save.fieldErrors.name}
          />
          <TextField
            label={t('lessonTimes.from')}
            type="time"
            required
            value={form.starts_at}
            onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            errors={save.fieldErrors.starts_at}
          />
          <TextField
            label={t('lessonTimes.to')}
            type="time"
            required
            value={form.ends_at}
            onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
            errors={save.fieldErrors.ends_at}
          />
        </div>
        <ErrorBanner message={save.error} />
        <div className="flex flex-wrap gap-2">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {editing ? t('common.save') : t('lessonTimes.addButton')}
          </PrimaryButton>
          {editing && (
            <button type="button" onClick={stopEditing} className="rounded-md px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100">
              {t('common.cancel')}
            </button>
          )}
        </div>
      </form>

      <ErrorBanner message={periods.error ?? remove.error} />
      <DataTable
        rows={periods.items}
        loading={periods.loading}
        rowKey={(p) => p.id}
        emptyMessage={t('lessonTimes.empty')}
        columns={[
          { header: t('common.name'), cell: (p) => p.name },
          { header: t('timetable.time'), cell: (p) => `${p.starts_at}–${p.ends_at}` },
          {
            header: t('common.actions'),
            cell: (p) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-label={t('lessonTimes.change', { name: p.name })}
                  onClick={() => {
                    save.reset()
                    setEditing(p)
                    setForm({ name: p.name, starts_at: p.starts_at, ends_at: p.ends_at })
                  }}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
                >
                  {t('lessonTimes.changeButton')}
                </button>
                <DangerButton onClick={() => handleDelete(p)} disabled={remove.submitting} aria-label={t('common.deleteAria', { name: p.name })}>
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
