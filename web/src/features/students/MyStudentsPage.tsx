import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { MyStudentRow } from '../../types/myStudents'
import { sectionLabel } from '../academic-structure/sectionLabel'

/**
 * /teacher/students: the students in the sections the teacher teaches now,
 * by section (planning report v1.1, section 3, "My students").
 */
export function MyStudentsPage() {
  const { t } = useI18n()
  const students = useCollection<MyStudentRow>('/my/students')

  const bySection = new Map<string, MyStudentRow[]>()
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
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('myStudents.title')}</h1>
        <p className="mt-2 max-w-3xl text-neutral-600">{t('myStudents.intro')}</p>
      </div>

      <ErrorBanner message={students.error} />
      {students.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : students.items.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-6 text-neutral-600">{t('myStudents.none')}</p>
      ) : (
        [...bySection.entries()].map(([label, list]) => (
          <div key={label}>
            <h2 className="text-lg font-semibold text-neutral-900">{label}</h2>
            <ul className="mt-2 divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {list.map((student) => (
                <li key={student.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
                  <Link to={`/teacher/students/${student.id}`} className="font-medium text-primary-700 hover:underline">
                    {student.name}
                  </Link>
                  <span className="text-sm text-neutral-600">
                    <span className="font-mono text-xs">{student.student_number}</span>
                    {' · '}
                    {student.family_count === 0
                      ? t('myStudents.noFamily')
                      : student.family_count === 1
                        ? t('myStudents.family.one')
                        : t('myStudents.family.other', { count: student.family_count })}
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
