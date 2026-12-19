import { useState } from 'react'
import { Link } from 'react-router'
import { ErrorBanner, PrimaryButton } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { AssignmentCopyPreview, AssignmentCopyResult } from '../../types/assignmentCopy'
import { SectionPairPicker } from '../academic-structure/SectionPairPicker'
import { sectionLabel } from '../academic-structure/sectionLabel'

const statusStyle = {
  new: 'text-primary-800',
  exists: 'text-neutral-600',
  teacher_inactive: 'text-warning-800',
}

/**
 * /admin/copy-assignments: copy a class's teacher assignments into another
 * class, usually next year's. Teachers see it in their own lists once that
 * year is made current.
 */
export function CopyAssignmentsPage() {
  const { t } = useI18n()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  return (
    <section className="space-y-6">
      <div>
        <Link to="/admin/assignments" className="text-sm text-primary-700 hover:underline">
          ← {t('nav.assignments')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('copyAssignments.title')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('copyAssignments.intro')}</p>
      </div>

      <SectionPairPicker fromLabel="copyAssignments.from" toLabel="copyAssignments.to" from={from} to={to} onFrom={setFrom} onTo={setTo} />

      {from && to && from !== to && <Assignments key={`${from}-${to}`} from={from} to={to} />}
    </section>
  )
}

function Assignments({ from, to }: { from: string; to: string }) {
  const { t } = useI18n()
  const preview = useResource<AssignmentCopyPreview>(`/assignment-copies?from_section_id=${from}&to_section_id=${to}`)
  const action = useApiAction()
  const [result, setResult] = useState<AssignmentCopyResult | null>(null)
  const data = result ?? preview.data

  if (preview.loading) {
    return (
      <p role="status" className="text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }
  if (!data) return <ErrorBanner message={preview.error} />

  const toCopy = data.assignments.filter((a) => a.status === 'new').length
  const target = sectionLabel(data.to)

  async function handleCopy() {
    const done = await action.run<{ data: AssignmentCopyResult }>('POST', '/assignment-copies', {
      from_section_id: Number(from),
      to_section_id: Number(to),
    })
    if (done) setResult(done.data.data)
  }

  return (
    <div className="space-y-4">
      {result && (
        <p role="status" className="rounded-lg border border-primary-200 bg-primary-50 p-4 text-neutral-900">
          {result.created === 1 ? t('copyAssignments.done.one') : t('copyAssignments.done.other', { count: result.created })}{' '}
          {t('copyAssignments.doneNote', { year: data.to.academic_year.name })}
        </p>
      )}
      <ErrorBanner message={action.error} />
      {data.assignments.length === 0 ? (
        <p className="text-neutral-600">{t('copyAssignments.none')}</p>
      ) : (
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <h2 className="font-semibold text-neutral-900">{t('copyAssignments.list', { section: sectionLabel(data.from) })}</h2>
          <ul className="mt-2 divide-y divide-neutral-100">
            {data.assignments.map((a) => (
              <li key={`${a.teacher.id}-${a.subject.id}`} className="py-2">
                <span className="font-medium text-neutral-900">{a.subject.name}</span>
                <span className="text-neutral-700"> · {a.teacher.name}</span>
                <span className={`block text-sm ${statusStyle[a.status]}`}>{t(`copyAssignments.status.${a.status}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {data.assignments.length > 0 && (
        <PrimaryButton type="button" onClick={handleCopy} disabled={action.submitting || toCopy === 0}>
          {toCopy === 1
            ? t('copyAssignments.submit.one', { section: target })
            : t('copyAssignments.submit.other', { count: toCopy, section: target })}
        </PrimaryButton>
      )}
    </div>
  )
}
