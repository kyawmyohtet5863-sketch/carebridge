import type { ReactNode } from 'react'
import { useI18n } from '../../i18n/I18nContext'
import { useAccess } from './useAccess'

interface RequireAccessProps {
  allow: (access: ReturnType<typeof useAccess>) => boolean
  children: ReactNode
}

/** Shows a page only to administrators it is meant for. The API still checks every request. */
export function RequireAccess({ allow, children }: RequireAccessProps) {
  const access = useAccess()
  const { t } = useI18n()

  if (!allow(access)) {
    return (
      <p role="alert" className="rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-900">
        {t('access.denied')}
      </p>
    )
  }
  return children
}
