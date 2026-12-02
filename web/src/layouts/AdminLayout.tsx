import { NavLink, Outlet } from 'react-router'

const links = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/academic-years', label: 'Academic years' },
  { to: '/admin/classes', label: 'Classes' },
  { to: '/admin/sections', label: 'Sections' },
  { to: '/admin/subjects', label: 'Subjects' },
]

export function AdminLayout() {
  return (
    <div className="flex flex-col gap-6 py-8 md:flex-row">
      <nav aria-label="Administration" className="md:w-52 md:shrink-0">
        <ul className="flex gap-1 overflow-x-auto md:flex-col">
          {links.map((link) => (
            <li key={link.to}>
              <NavLink
                to={link.to}
                end={link.end}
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
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}
