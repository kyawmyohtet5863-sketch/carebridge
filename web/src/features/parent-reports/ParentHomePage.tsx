import { Link } from 'react-router'
import { ErrorBanner } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import type { Child } from '../../types/parent'
import { sectionLabel } from '../academic-structure/sectionLabel'
import { useAuth } from '../auth/AuthContext'

/** /parent: the guardian's linked children. */
export function ParentHomePage() {
  const { user } = useAuth()
  const children = useCollection<Child>('/my/children')

  return (
    <section className="space-y-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-700">Parent / guardian</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">My children</h1>
          <p className="mt-2 text-slate-600">Welcome, {user?.name}.</p>
        </div>
        <Link
          to="/parent/add-child"
          className="rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50"
        >
          Add a child
        </Link>
      </div>

      <ErrorBanner message={children.error} />

      {children.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : children.items.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">
          No children are linked to your account yet.{' '}
          <Link to="/parent/add-child" className="text-teal-700 underline">
            Ask the school to add your child
          </Link>
          .
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {children.items.map((child) => (
            <li key={child.id} className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-semibold text-slate-900">{child.name}</h2>
              <p className="text-sm text-slate-600">
                {child.section ? sectionLabel(child.section) : 'Not enrolled in a class'}
                {!child.is_active && ' · No longer enrolled'}
              </p>
              <p className="mt-3 text-sm text-slate-600">
                {child.published_reports_count === 0
                  ? 'No published reports yet.'
                  : `${child.published_reports_count} published ${child.published_reports_count === 1 ? 'report' : 'reports'}`}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/parent/children/${child.id}/reports`}
                  aria-label={`Reports for ${child.name}`}
                  className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Reports
                </Link>
                <Link
                  to={`/parent/children/${child.id}/attendance`}
                  aria-label={`Attendance for ${child.name}`}
                  className="rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50"
                >
                  Attendance
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
