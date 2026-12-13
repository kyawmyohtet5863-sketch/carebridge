import { useState } from 'react'
import { Link } from 'react-router'
import { ErrorBanner, PrimaryButton, SelectField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { Section } from '../../types/academic'
import type { EnrollmentMovePreview, EnrollmentMoveResult } from '../../types/enrollmentMove'
import { sectionLabel } from '../academic-structure/sectionLabel'

/**
 * /admin/move-class: enrol a section's students in a section of another
 * year in one go. Their earlier class is kept, and their current class only
 * changes when the target year is made current.
 */
export function MoveClassPage() {
  const { t } = useI18n()
  const sections = useCollection<Section>('/sections')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const fromSection = sections.items.find((s) => String(s.id) === from)
  // Grouped by year, so the same class name in two years cannot be confused.
  const years = [...new Map(sections.items.map((s) => [s.academic_year.id, s.academic_year])).values()]
  const options = (except?: Section) =>
    years.map((year) => (
      <optgroup key={year.id} label={year.name}>
        {sections.items
          .filter((s) => s.academic_year.id === year.id && s.id !== except?.id)
          .map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
      </optgroup>
    ))

  return (
    <section className="space-y-6">
      <div>
        <Link to="/admin/students" className="text-sm text-primary-700 hover:underline">
          ← {t('nav.students')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('moveClass.title')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('moveClass.intro')}</p>
      </div>

      <ErrorBanner message={sections.error} />
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <SelectField label={t('moveClass.from')} value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">{t('common.select')}</option>
          {options()}
        </SelectField>
        <SelectField label={t('moveClass.to')} value={to} onChange={(e) => setTo(e.target.value)} disabled={!fromSection}>
          <option value="">{t('common.select')}</option>
          {options(fromSection)}
        </SelectField>
      </div>

      {from && to && from !== to && <Students key={`${from}-${to}`} from={from} to={to} />}
    </section>
  )
}

function Students({ from, to }: { from: string; to: string }) {
  const { t } = useI18n()
  const preview = useResource<EnrollmentMovePreview>(`/enrollment-moves?from_section_id=${from}&to_section_id=${to}`)
  const action = useApiAction()
  const [result, setResult] = useState<EnrollmentMoveResult | null>(null)
  const data = result ?? preview.data
  // Students not yet in a class that year are ticked; moving someone out of another class is a choice.
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const chosen = picked ?? new Set(preview.data?.students.filter((s) => !s.in_target_year).map((s) => s.id) ?? [])

  if (preview.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!data) return <ErrorBanner message={preview.error} />

  const toggle = (id: string) => {
    const next = new Set(chosen)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }
  const target = sectionLabel(data.to)

  async function handleMove() {
    setResult(null)
    const body = { from_section_id: Number(from), to_section_id: Number(to), students: [...chosen] }
    const done = await action.run<{ data: EnrollmentMoveResult }>('POST', '/enrollment-moves', body)
    if (done) {
      setResult(done.data.data)
      setPicked(new Set())
    }
  }

  return (
    <div className="space-y-4">
      {result && (
        <p role="status" className="rounded-lg border border-primary-200 bg-primary-50 p-4 text-neutral-900">
          {t('moveClass.done', { enrolled: result.enrolled, moved: result.moved, unchanged: result.unchanged })}{' '}
          {t('moveClass.doneNote', { year: data.to.academic_year.name })}
        </p>
      )}
      <ErrorBanner message={action.error ?? action.fieldErrors.students?.[0] ?? null} />
      {data.students.length === 0 ? (
        <p className="text-neutral-600">{t('moveClass.none')}</p>
      ) : (
        <fieldset className="rounded-lg border border-neutral-200 bg-white p-4">
          <legend className="px-1 font-semibold text-neutral-900">{t('moveClass.students', { section: sectionLabel(data.from) })}</legend>
          <div className="mb-3 flex gap-3 text-sm">
            <button type="button" onClick={() => setPicked(new Set(data.students.map((s) => s.id)))} className="text-primary-700 hover:underline">
              {t('moveClass.all')}
            </button>
            <button type="button" onClick={() => setPicked(new Set())} className="text-primary-700 hover:underline">
              {t('moveClass.noneSelected')}
            </button>
          </div>
          <ul className="divide-y divide-neutral-100">
            {data.students.map((s) => (
              <li key={s.id} className="py-2">
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />
                  <span>
                    <span className="font-medium text-neutral-900">{s.name}</span>{' '}
                    <span className="font-mono text-sm text-neutral-600">{s.student_number}</span>
                    <span className="block text-sm text-neutral-600">
                      {!s.in_target_year
                        ? t('moveClass.notYet', { year: data.to.academic_year.name })
                        : s.in_target_year.id === data.to.id
                          ? t('moveClass.alreadyHere')
                          : t('moveClass.elsewhere', { section: sectionLabel(s.in_target_year) })}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {data.students.length > 0 && (
        <PrimaryButton type="button" onClick={handleMove} disabled={action.submitting || chosen.size === 0}>
          {chosen.size === 1 ? t('moveClass.submit.one', { section: target }) : t('moveClass.submit.other', { count: chosen.size, section: target })}
        </PrimaryButton>
      )}
    </div>
  )
}
