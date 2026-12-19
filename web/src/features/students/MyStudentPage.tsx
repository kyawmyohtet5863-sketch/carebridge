import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useResource } from '../../hooks/useResource'
import { useI18n } from '../../i18n/I18nContext'
import type { MyStudent } from '../../types/myStudents'
import { sectionLabel } from '../academic-structure/sectionLabel'

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
      <h2 className="font-semibold text-neutral-900">{title}</h2>
      <div className="mt-2 text-sm text-neutral-800">{children}</div>
    </div>
  )
}

/**
 * /teacher/students/:id: what a teacher needs to work with one student and
 * their family: the verified family, the other teachers, this month's
 * attendance, and where support and growth stand. No dates of birth or
 * contact details.
 */
export function MyStudentPage() {
  const { t, formatDate } = useI18n()
  const { studentId = '' } = useParams()
  const page = useResource<MyStudent>(`/my/students/${studentId}`)
  const data = page.data
  const day = (date: string) => formatDate(`${date}T00:00:00`, { day: 'numeric', month: 'long' })

  return (
    <section className="max-w-3xl space-y-6 py-8">
      <Link to="/teacher/students" className="text-sm text-primary-700 hover:underline">
        ← {t('myStudents.title')}
      </Link>
      {page.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : !data ? (
        <ErrorBanner message={page.status === 404 ? t('myStudents.notFound') : page.error} />
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">{data.student.name}</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {data.student.student_number}
              {data.student.section && ` · ${sectionLabel(data.student.section)}`}
              {data.your_subjects.length > 0 &&
                ` · ${t('myStudents.youTeach', { subjects: data.your_subjects.join(t('common.listSeparator')) })}`}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card title={t('myStudents.familyTitle')}>
              {data.family.length === 0 ? (
                <p className="text-neutral-600">{t('myStudents.familyNone')}</p>
              ) : (
                <ul className="space-y-1">
                  {data.family.map((f) => (
                    <li key={`${f.name}-${f.relationship}`}>
                      <span className="font-medium">{f.name}</span>
                      {f.relationship && <span className="text-neutral-600"> · {f.relationship}</span>}
                      {f.verified_on && (
                        <span className="block text-xs text-neutral-600">
                          {t('myStudents.verifiedOn', { date: formatDate(`${f.verified_on}T00:00:00`) })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-neutral-600">{t('myStudents.familyNote')}</p>
            </Card>

            <Card title={t('myStudents.teachersTitle')}>
              <ul className="space-y-1">
                {data.teachers.map((teacher) => (
                  <li key={teacher.name}>
                    <span className="font-medium">{teacher.is_you ? t('myStudents.you', { name: teacher.name }) : teacher.name}</span>
                    {teacher.subjects && <span className="text-neutral-600"> · {teacher.subjects}</span>}
                  </li>
                ))}
              </ul>
            </Card>

            <Card title={t('myStudents.attendanceTitle', { from: day(data.attendance.from), to: day(data.attendance.to) })}>
              <dl className="grid grid-cols-4 gap-2 text-center">
                {(['present', 'absent', 'late', 'leave'] as const).map((status) => (
                  <div key={status}>
                    <dt className="text-xs text-neutral-600">{t(`attendance.status.${status}`)}</dt>
                    <dd className="text-lg font-semibold text-neutral-900">{data.attendance.totals[status]}</dd>
                  </div>
                ))}
              </dl>
            </Card>

            <Card title={t('growth.title')}>
              <ul className="space-y-1">
                <li>
                  {data.support.open === 0
                    ? t('myStudents.supportNone')
                    : data.support.open === 1
                      ? t('myStudents.support.one')
                      : t('myStudents.support.other', { count: data.support.open })}
                  {data.support.waiting_for_agreement > 0 &&
                    ` ${t('myStudents.supportWaiting', { count: data.support.waiting_for_agreement })}`}
                  {data.support.past_follow_up > 0 && ` ${t('myStudents.supportPast', { count: data.support.past_follow_up })}`}
                </li>
                <li>{t('myStudents.portfolio', { yours: data.portfolio.yours, shared: data.portfolio.shared_with_you })}</li>
              </ul>
              <p className="mt-3 flex flex-wrap gap-4">
                <Link to={`/teacher/support/${data.student.id}`} className="font-medium text-primary-700 hover:underline">
                  {t('support.title')}
                </Link>
                <Link to={`/teacher/portfolio/${data.student.id}`} className="font-medium text-primary-700 hover:underline">
                  {t('portfolio.title')}
                </Link>
              </p>
            </Card>
          </div>
        </>
      )}
    </section>
  )
}
