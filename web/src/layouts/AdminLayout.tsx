import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useAccess } from '../features/auth/useAccess'
import type { MessageKey } from '../i18n/en'
import { useI18n } from '../i18n/I18nContext'

type Access = ReturnType<typeof useAccess>

interface NavItem {
  to: string
  label: MessageKey
  end?: boolean
  /** Shown only when this returns true. The API still checks every request. */
  show: (a: Access) => boolean
}

const always = () => true
const mainAdmin = (a: Access) => a.isMainAdmin
const settings = (a: Access) => a.can('settings.academic')

const groups: { heading: MessageKey | null; links: NavItem[] }[] = [
  { heading: null, links: [{ to: '/admin', label: 'nav.overview', end: true, show: always }] },
  {
    heading: 'nav.people',
    links: [
      { to: '/admin/students', label: 'nav.students', show: (a) => a.canAnywhere('students.manage') },
      { to: '/admin/move-class', label: 'nav.moveClass', show: (a) => a.canAnywhere('students.manage') },
      { to: '/admin/teachers', label: 'nav.teachers', show: mainAdmin },
      { to: '/admin/guardians', label: 'nav.guardians', show: mainAdmin },
      { to: '/admin/link-requests', label: 'nav.linkRequests', show: (a) => a.canAnywhere('guardian_links.verify') },
      { to: '/admin/family-requests', label: 'nav.familyRequests', show: (a) => a.canAnywhere('requests.manage') },
      { to: '/admin/support', label: 'nav.support', show: (a) => a.canAnywhere('support.manage') },
      { to: '/admin/assignments', label: 'nav.assignments', show: (a) => a.canAnywhere('assignments.manage') },
      { to: '/admin/timetable', label: 'nav.timetable', show: (a) => a.canAnywhere('assignments.manage') },
      { to: '/admin/absences', label: 'nav.absences', show: (a) => a.canAnywhere('assignments.manage') },
      { to: '/admin/copy-assignments', label: 'nav.copyAssignments', show: (a) => a.canAnywhere('assignments.manage') },
      { to: '/admin/sub-admins', label: 'nav.subAdmins', show: mainAdmin },
      { to: '/admin/main-admins', label: 'nav.mainAdmins', show: mainAdmin },
    ],
  },
  {
    heading: 'nav.records',
    links: [
      { to: '/admin/attendance', label: 'nav.attendance', show: (a) => a.canAnywhere('attendance.record', 'attendance.correct') },
      {
        to: '/admin/reports',
        label: 'nav.reports',
        show: (a) => a.canAnywhere('reports.review', 'reports.publish', 'assessments.edit'),
      },
    ],
  },
  {
    heading: 'nav.structure',
    links: [
      { to: '/admin/academic-years', label: 'nav.academicYears', show: settings },
      { to: '/admin/classes', label: 'nav.classes', show: settings },
      { to: '/admin/sections', label: 'nav.sections', show: settings },
      { to: '/admin/subjects', label: 'nav.subjects', show: settings },
      { to: '/admin/exam-periods', label: 'nav.examPeriods', show: settings },
      { to: '/admin/settings/calendar', label: 'nav.calendar', show: settings },
      { to: '/admin/settings/lesson-times', label: 'nav.lessonTimes', show: settings },
    ],
  },
  {
    heading: 'nav.settings',
    links: [
      { to: '/admin/settings/language', label: 'nav.language', show: (a) => a.can('settings.language') },
      { to: '/admin/settings/timezone', label: 'nav.timezone', show: mainAdmin },
      {
        to: '/admin/settings/branding',
        label: 'nav.branding',
        show: (a) => a.can('branding.edit') || a.can('branding.publish'),
      },
      { to: '/admin/settings/publishing', label: 'nav.publishing', show: mainAdmin },
      { to: '/admin/settings/portfolio', label: 'nav.portfolioSharing', show: mainAdmin },
      { to: '/admin/audit', label: 'nav.audit', show: (a) => a.isMainAdmin || a.can('audit.read') },
    ],
  },
]

export function AdminLayout() {
  const access = useAccess()
  const { t } = useI18n()
  const { pathname } = useLocation()
  const strip = useRef<HTMLDivElement>(null)
  const visible = groups
    .map((group) => ({ ...group, links: group.links.filter((link) => link.show(access)) }))
    .filter((group) => group.links.length > 0)

  // On a phone the menu is one line that scrolls sideways: bring the open page's link into view.
  useEffect(() => {
    const box = strip.current
    const current = box?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!box || !current || box.scrollWidth <= box.clientWidth) return
    box.scrollLeft = current.offsetLeft - (box.clientWidth - current.offsetWidth) / 2
  }, [pathname])

  return (
    <div className="flex flex-col gap-6 py-8 md:flex-row">
      <nav aria-label={t('nav.administration')} className="md:w-52 md:shrink-0">
        <div ref={strip} className="relative flex items-end gap-4 overflow-x-auto pb-1 md:flex-col md:items-stretch md:overflow-visible md:pb-0">
          {visible.map((group) => (
            <div key={group.heading ?? 'main'}>
              {group.heading && (
                <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{t(group.heading)}</p>
              )}
              <ul className="flex gap-1 md:flex-col">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <NavLink
                      to={link.to}
                      end={link.end ?? false}
                      className={({ isActive }) =>
                        `block whitespace-nowrap rounded-md md:wrap-anywhere md:whitespace-normal px-3 py-2 text-sm font-medium ${
                          isActive ? 'bg-primary-50 text-primary-800' : 'text-neutral-700 hover:bg-neutral-100'
                        }`
                      }
                    >
                      {t(link.label)}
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
