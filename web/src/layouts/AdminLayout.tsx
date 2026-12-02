import { NavLink, Outlet } from 'react-router'

const groups = [
  { heading: null, links: [{ to: '/admin', label: 'Overview', end: true }] },
  {
    heading: 'People',
    links: [
      { to: '/admin/students', label: 'Students' },
      { to: '/admin/teachers', label: 'Teachers' },
      { to: '/admin/guardians', label: 'Parents and guardians' },
      { to: '/admin/assignments', label: 'Teacher assignments' },
    ],
  },
  {
    heading: 'Records',
    links: [
      { to: '/admin/attendance', label: 'Attendance' },
      { to: '/admin/reports', label: 'Monthly reports' },
    ],
  },
  {
    heading: 'School structure',
    links: [
      { to: '/admin/academic-years', label: 'Academic years' },
      { to: '/admin/classes', label: 'Classes' },
      { to: '/admin/sections', label: 'Sections' },
      { to: '/admin/subjects', label: 'Subjects' },
      { to: '/admin/exam-periods', label: 'Exam periods' },
    ],
  },
]

export function AdminLayout() {
  return (
    <div className="flex flex-col gap-6 py-8 md:flex-row">
      <nav aria-label="Administration" className="md:w-52 md:shrink-0">
        <div className="flex gap-4 overflow-x-auto md:flex-col">
          {groups.map((group) => (
            <div key={group.heading ?? 'main'}>
              {group.heading && (
                <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.heading}</p>
              )}
              <ul className="flex gap-1 md:flex-col">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <NavLink
                      to={link.to}
                      end={'end' in link ? link.end : false}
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
