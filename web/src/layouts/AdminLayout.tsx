import { NavLink, Outlet } from 'react-router'
import { useAccess } from '../features/auth/useAccess'

type Access = ReturnType<typeof useAccess>

interface NavItem {
  to: string
  label: string
  end?: boolean
  /** Shown only when this returns true. The API still checks every request. */
  show: (a: Access) => boolean
}

const always = () => true
const mainAdmin = (a: Access) => a.isMainAdmin
const settings = (a: Access) => a.can('settings.academic')

const groups: { heading: string | null; links: NavItem[] }[] = [
  { heading: null, links: [{ to: '/admin', label: 'Overview', end: true, show: always }] },
  {
    heading: 'People',
    links: [
      { to: '/admin/students', label: 'Students', show: (a) => a.canAnywhere('students.manage') },
      { to: '/admin/teachers', label: 'Teachers', show: mainAdmin },
      { to: '/admin/guardians', label: 'Parents and guardians', show: mainAdmin },
      { to: '/admin/link-requests', label: 'Guardian link requests', show: (a) => a.canAnywhere('guardian_links.verify') },
      { to: '/admin/assignments', label: 'Teacher assignments', show: (a) => a.canAnywhere('assignments.manage') },
      { to: '/admin/sub-admins', label: 'Sub-admin access', show: mainAdmin },
    ],
  },
  {
    heading: 'Records',
    links: [
      { to: '/admin/attendance', label: 'Attendance', show: (a) => a.canAnywhere('attendance.correct') },
      {
        to: '/admin/reports',
        label: 'Monthly reports',
        show: (a) => a.canAnywhere('reports.review', 'reports.publish', 'assessments.edit'),
      },
    ],
  },
  {
    heading: 'School structure',
    links: [
      { to: '/admin/academic-years', label: 'Academic years', show: settings },
      { to: '/admin/classes', label: 'Classes', show: settings },
      { to: '/admin/sections', label: 'Sections', show: settings },
      { to: '/admin/subjects', label: 'Subjects', show: settings },
      { to: '/admin/exam-periods', label: 'Exam periods', show: settings },
    ],
  },
]

export function AdminLayout() {
  const access = useAccess()
  const visible = groups
    .map((group) => ({ ...group, links: group.links.filter((link) => link.show(access)) }))
    .filter((group) => group.links.length > 0)

  return (
    <div className="flex flex-col gap-6 py-8 md:flex-row">
      <nav aria-label="Administration" className="md:w-52 md:shrink-0">
        <div className="flex gap-4 overflow-x-auto md:flex-col">
          {visible.map((group) => (
            <div key={group.heading ?? 'main'}>
              {group.heading && (
                <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.heading}</p>
              )}
              <ul className="flex gap-1 md:flex-col">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <NavLink
                      to={link.to}
                      end={link.end ?? false}
                      className={({ isActive }) =>
                        `block whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${
                          isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-100'
                        }`
                      }
                    >
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}
