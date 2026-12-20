import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { ExamPeriod, GradeBand } from '../../types/results'
import { GradeKey } from './Grades'

interface Row {
  key: number
  grade: string
  min_percent: string
  meaning: string
}

interface GradeBandsResponse {
  exam_period: ExamPeriod
  locked: boolean
}

let nextKey = 1
const toRows = (bands: GradeBand[]): Row[] =>
  bands.map((b) => ({ key: nextKey++, grade: b.grade, min_percent: String(b.min_percent), meaning: b.meaning ?? '' }))
const blankRow = (min = ''): Row => ({ key: nextKey++, grade: '', min_percent: min, meaning: '' })

/**
 * /admin/exam-periods/:id/grades: the school's own grades for one exam period
 * (planning report v1.1, section 6). None by default; reports then show marks
 * only. Locked once a report of the period is published.
 */
export function GradeBandsPage() {
  const { t } = useI18n()
  const { periodId } = useParams()
  const path = `/exam-periods/${periodId}/grade-bands`
  const current = useResource<GradeBandsResponse>(path)
  const periods = useCollection<ExamPeriod>('/exam-periods')
  const save = useApiAction()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [saved, setSaved] = useState(false)

  const data = current.data
  const shown = rows ?? toRows(data?.exam_period.grade_bands ?? [])
  const others = periods.items.filter((p) => String(p.id) !== periodId && p.grade_bands.length > 0)
  const errors = save.fieldErrors

  function change(next: Row[]) {
    setRows(next)
    setSaved(false)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const bands = shown.map((r) => ({ grade: r.grade.trim(), min_percent: Number(r.min_percent), meaning: r.meaning.trim() || null }))
    if (await save.run('PUT', path, { bands })) {
      setRows(null)
      setSaved(true)
      await current.reload()
    }
  }

  return (
    <section className="max-w-3xl space-y-6">
      <Link to="/admin/exam-periods" className="text-sm text-primary-700 hover:underline">
        ← {t('nav.examPeriods')}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{data ? t('grades.title', { period: data.exam_period.name }) : t('grades.titleLoading')}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t('grades.intro')}</p>
      </div>

      <ErrorBanner message={current.error} />
      {current.loading && !data ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : data?.locked ? (
        <div className="space-y-2 rounded-lg border border-neutral-200 bg-white p-4">
          <p role="note" className="text-sm text-neutral-700">
            {t('grades.locked')}
          </p>
          {data.exam_period.grade_bands.length > 0 ? <GradeKey bands={data.exam_period.grade_bands} /> : <p className="text-sm">{t('grades.none')}</p>}
        </div>
      ) : (
        data && (
          <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
            {shown.length === 0 ? (
              <p className="text-sm text-neutral-700">{t('grades.none')}</p>
            ) : (
              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-neutral-900">{t('grades.bands')}</legend>
                {shown.map((row, index) => (
                  <div key={row.key} className="grid items-start gap-3 rounded-md bg-neutral-50 p-3 sm:grid-cols-[1fr_1fr_2fr_auto]">
                    <TextField
                      label={t('grades.grade')}
                      value={row.grade}
                      maxLength={10}
                      required
                      onChange={(e) => change(shown.map((r) => (r.key === row.key ? { ...r, grade: e.target.value } : r)))}
                      errors={errors[`bands.${index}.grade`]}
                    />
                    <TextField
                      label={t('grades.fromPercent')}
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      required
                      value={row.min_percent}
                      onChange={(e) => change(shown.map((r) => (r.key === row.key ? { ...r, min_percent: e.target.value } : r)))}
                      errors={errors[`bands.${index}.min_percent`]}
                    />
                    <TextField
                      label={t('grades.meaning')}
                      value={row.meaning}
                      maxLength={60}
                      onChange={(e) => change(shown.map((r) => (r.key === row.key ? { ...r, meaning: e.target.value } : r)))}
                      errors={errors[`bands.${index}.meaning`]}
                    />
                    <button
                      type="button"
                      onClick={() => change(shown.filter((r) => r.key !== row.key))}
                      aria-label={t('grades.removeAria', { grade: row.grade || String(index + 1) })}
                      className="self-end rounded-md border border-danger-300 px-3 py-2 text-sm font-medium text-danger-700 hover:bg-danger-50"
                    >
                      {t('common.remove')}
                    </button>
                  </div>
                ))}
              </fieldset>
            )}
            <p className="text-xs text-neutral-600">{t('grades.rule')}</p>

            <div className="flex flex-wrap items-end gap-3">
              <button
                type="button"
                onClick={() => change([...shown, blankRow(shown.length === 0 ? '0' : '')])}
                className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
              >
                {t('grades.add')}
              </button>
              {others.length > 0 && (
                <div className="min-w-56">
                  <SelectField
                    label={t('grades.copyFrom')}
                    value=""
                    onChange={(e) => {
                      const from = others.find((p) => String(p.id) === e.target.value)
                      if (from) change(toRows(from.grade_bands))
                    }}
                  >
                    <option value="">{t('common.select')}</option>
                    {others.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </SelectField>
                </div>
              )}
            </div>

            <ErrorBanner message={save.error ?? errors.bands?.[0] ?? null} />
            <div className="flex items-center gap-3">
              <PrimaryButton type="submit" disabled={save.submitting || rows === null}>
                {shown.length === 0 ? t('grades.saveNone') : t('grades.save')}
              </PrimaryButton>
              {saved && (
                <p role="status" className="text-sm text-primary-800">
                  {t('common.saved')}
                </p>
              )}
            </div>
          </form>
        )
      )}
    </section>
  )
}
