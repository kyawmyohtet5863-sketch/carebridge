import { Link } from 'react-router'
import { NewBadge } from '../../components/NewBadge'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { PortfolioStudent } from '../../types/portfolio'
import { sectionLabel } from '../academic-structure/sectionLabel'

/** /teacher/portfolio: the students in the sections the teacher teaches, by section, with their growth portfolio and support goals. */
export function PortfolioStudentsPage() {
  const { t } = useI18n()
  const students = useCollection<PortfolioStudent>('/portfolio/students')

  const bySection = new Map<string, PortfolioStudent[]>()
  for (const student of students.items) {
    const label = student.section ? sectionLabel(student.section) : t('parent.notEnrolled')
    bySection.set(label, [...(bySection.get(label) ?? []), student])
  }

  return (
    <section className="space-y-6 py-8">
      <div>
        <Link to="/teacher" className="text-sm text-primary-700 hover:underline">
          {t('teacher.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('growth.title')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('portfolio.studentsIntro')}</p>
      </div>

      <ErrorBanner message={students.error} />

      {students.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : students.items.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('portfolio.noStudents')}</p>
      ) : (
        [...bySection.entries()].map(([label, list]) => (
          <div key={label}>
            <h2 className="text-lg font-semibold text-neutral-900">{label}</h2>
            <ul className="mt-2 divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {list.map((student) => (
                <li key={student.id} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span>
                    <span className="text-neutral-900">{student.name}</span>{' '}
                    <span className="font-mono text-xs text-neutral-500">{student.student_number}</span>
                    {student.new_entries > 0 && (
                      <>
                        {' '}
                        <NewBadge
                          label={
                            student.new_entries === 1
                              ? t('whatsNew.entriesShort.one')
                              : t('whatsNew.entriesShort.other', { count: student.new_entries })
                          }
                        />
                      </>
                    )}
                  </span>
                  <span className="flex flex-wrap gap-4">
                    <Link
                      to={`/teacher/portfolio/${student.id}`}
                      aria-label={t('portfolio.openFor', { name: student.name })}
                      className="text-sm font-medium text-primary-700 hover:underline"
                    >
                      {t('portfolio.title')}
                    </Link>
                    <Link
                      to={`/teacher/support/${student.id}`}
                      aria-label={t('support.openFor', { name: student.name })}
                      className="text-sm font-medium text-primary-700 hover:underline"
                    >
                      {t('support.title')}
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}
