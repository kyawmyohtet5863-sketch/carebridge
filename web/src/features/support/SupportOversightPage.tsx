import { useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, SelectField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Section } from '../../types/academic'
import type { OverseenGoal } from '../../types/support'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAccess } from '../auth/useAccess'
import { GoalStatusBadge } from './GoalStatusBadge'

const shows = ['past_follow_up', 'open', 'finished'] as const
type Show = (typeof shows)[number]

/**
 * /admin/support: support goals of students in the reader's sections
 * (planning report v1.1, section 3, "Support oversight"). Read only: the
 * student's teachers and family agree and run the goals.
 */
export function SupportOversightPage() {
  const { t, formatDate } = useI18n()
  const [show, setShow] = useState<Show>('past_follow_up')
  const [sectionId, setSectionId] = useState('')
  const [page, setPage] = useState(1)
  const sections = useCollection<Section>('/sections')
  const allowed = useAccess().sectionsFor(sections.items, 'support.manage')
  const goals = useCollection<OverseenGoal>(
    `/support-goals?show=${show}&page=${page}${sectionId ? `&section_id=${sectionId}` : ''}`,
  )
  const day = (date: string) => formatDate(`${date}T00:00:00`)

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.support')}</h1>
        <p className="mt-1 max-w-2xl text-neutral-600">{t('oversight.intro')}</p>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="w-full sm:w-auto sm:min-w-64">
          <SelectField
            label={t('oversight.show')}
            value={show}
            onChange={(e) => {
              setShow(e.target.value as Show)
              setPage(1)
            }}
          >
            {shows.map((value) => (
              <option key={value} value={value}>
                {t(`oversight.filter.${value}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {allowed.length > 1 && (
          <div className="w-full sm:w-64">
            <SelectField
              label={t('common.section')}
              value={sectionId}
              onChange={(e) => {
                setSectionId(e.target.value)
                setPage(1)
              }}
            >
              <option value="">{t('oversight.allSections')}</option>
              {allowed.map((s) => (
                <option key={s.id} value={s.id}>
                  {sectionLabel(s)}
                </option>
              ))}
            </SelectField>
          </div>
        )}
      </div>
      {show === 'past_follow_up' && <p className="max-w-2xl text-sm text-neutral-600">{t('oversight.pastExplained')}</p>}

      <ErrorBanner message={goals.error} />
      <DataTable
        rows={goals.items}
        rowKey={(g) => g.id}
        loading={goals.loading}
        emptyMessage={t(`oversight.none.${show}`)}
        columns={[
          {
            header: t('common.student'),
            cell: (g) => `${g.student.name}${g.student.section ? `, ${sectionLabel(g.student.section)}` : ''}`,
          },
          {
            header: t('oversight.goal'),
            cell: (g) => (
              <Link
                to={`/admin/support/${g.id}`}
                aria-label={t('oversight.openAria', { goal: g.title, student: g.student.name })}
                className="font-medium text-primary-700 hover:underline"
              >
                {g.title}
              </Link>
            ),
          },
          {
            header: t('support.field.followUp'),
            cell: (g) => (
              <>
                {day(g.follow_up_on)}
                {g.past_follow_up && (
                  <span className="mt-1 block w-fit rounded-md bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-800">
                    {t('support.pastFollowUp')}
                  </span>
                )}
              </>
            ),
          },
          { header: t('common.status'), cell: (g) => <GoalStatusBadge status={g.status} /> },
          { header: t('support.field.responsible'), cell: (g) => g.responsible?.name ?? '—' },
        ]}
      />
      <Pagination meta={goals.meta} onPageChange={setPage} />
    </section>
  )
}
