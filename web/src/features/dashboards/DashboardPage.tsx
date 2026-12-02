import { useAuth } from '../auth/AuthContext'
import { roleLabel } from '../auth/roles'

interface DashboardPageProps {
  title: string
  /** What this role will be able to do here, shown until the features exist. */
  upcoming: string[]
}

/** Placeholder home page for each role, replaced feature by feature. */
export function DashboardPage({ title, upcoming }: DashboardPageProps) {
  const { user } = useAuth()

  return (
    <section className="py-10">
      <p className="text-sm font-medium text-teal-700">{user && roleLabel[user.role]}</p>
      <h1 className="mt-1 text-2xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 text-slate-600">Welcome, {user?.name}.</p>

      <div className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="font-medium text-slate-900">Coming soon</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-600">
          {upcoming.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function AdminDashboardPage() {
  return (
    <DashboardPage
      title="Administration"
      upcoming={[
        'Manage user accounts',
        'Academic years, classes, sections, and subjects',
        'Students, guardians, and guardian links',
        'Teacher assignments',
        'Review and publish monthly reports',
      ]}
    />
  )
}

export function TeacherDashboardPage() {
  return (
    <DashboardPage
      title="My classes"
      upcoming={['Take daily attendance', 'Enter monthly results', 'Write report comments', 'Submit reports for review']}
    />
  )
}

export function ParentDashboardPage() {
  return (
    <DashboardPage
      title="My children"
      upcoming={['Attendance summaries', 'Published monthly results', 'Teacher comments', 'Report history']}
    />
  )
}
