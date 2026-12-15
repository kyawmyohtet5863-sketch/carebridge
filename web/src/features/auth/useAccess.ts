import { useMemo } from 'react'
import type { Section } from '../../types/academic'
import type { Capability } from '../../types/user'
import { useAuth } from './AuthContext'

/**
 * What the signed-in administrator may do, from GET /me. Used to hide menus,
 * pages, and sections they cannot use; the API still checks every request.
 */
export function useAccess() {
  const { user } = useAuth()

  return useMemo(() => {
    const access = user?.access ?? {}
    const isMainAdmin = user?.role === 'main_admin'

    /** Granted for this section (or school-wide); with no section, needs a school-wide grant. */
    const can = (capability: Capability, sectionId?: number) => {
      const scope = access[capability]
      if (!scope) return false
      if (scope === 'school') return true
      return sectionId !== undefined && scope.includes(sectionId)
    }

    /** Granted anywhere at all. */
    const canAnywhere = (...capabilities: Capability[]) => capabilities.some((c) => Boolean(access[c]))

    /** Only the sections the capability covers (any of them, when several are given). */
    const sectionsFor = (sections: Section[], ...capabilities: Capability[]) =>
      sections.filter((s) => capabilities.some((c) => can(c, s.id)))

    return { isMainAdmin, can, canAnywhere, sectionsFor }
  }, [user])
}
