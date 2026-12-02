import type { ReactNode } from 'react'
import { useAccess } from './useAccess'

interface RequireAccessProps {
  allow: (access: ReturnType<typeof useAccess>) => boolean
  children: ReactNode
}

/** Shows a page only to administrators it is meant for. The API still checks every request. */
export function RequireAccess({ allow, children }: RequireAccessProps) {
  const access = useAccess()

  if (!allow(access)) {
    return (
      <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        You do not have access to this page. Ask the Main Admin if you need it.
      </p>
    )
  }
  return children
}
