import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import type { TeacherAssignment } from '../../types/assignments'
import { useAuth } from '../auth/AuthContext'

/** The teacher's home page: the sections and subjects they teach. */
export function TeacherHomePage() {
  const { user } = useAuth()
  const assignments = useCollection<TeacherAssignment>('/my/assignments')

  return (
    <section className="space-y-6 py-10">
      <div>
        <p className="text-sm font-medium text-teal-700">Teacher</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">My classes</h1>
        <p className="mt-2 text-slate-600">Welcome, {user?.name}.</p>
      </div>

      <ErrorBanner message={assignments.error} />

      {assignments.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : assignments.items.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">
          You have no class assignments yet. Please contact the school administrator.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assignments.items.map((a) => (
            <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">{a.section.academic_year.name}</p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">
                {a.section.class.name} {a.section.name}
              </h2>
              <p className="text-teal-800">{a.subject.name}</p>
              {a.student_count !== null && (
                <p className="mt-3 text-sm text-slate-600">
                  {a.student_count} {a.student_count === 1 ? 'student' : 'students'}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/teacher/attendance/${a.section.id}`}
                  aria-label={`Take attendance for ${a.section.class.name} ${a.section.name} (${a.subject.name})`}
                  className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Take attendance
                </Link>
                <Link
                  to={`/teacher/results/${a.section.id}/${a.subject.id}`}
                  aria-label={`Enter marks for ${a.section.class.name} ${a.section.name} (${a.subject.name})`}
                  className="rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50"
                >
                  Enter marks
                </Link>
                <Link
                  to={`/teacher/sections/${a.section.id}/reports`}
                  aria-label={`Monthly reports for ${a.section.class.name} ${a.section.name}`}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50"
                >
                  Reports
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
