import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useI18n } from '../../i18n/I18nContext'
import type { UserRole } from '../../types/user'
import { ChooseOwnPassword } from '../account/ChooseOwnPassword'
import { useAuth } from './AuthContext'
import { homePathFor } from './roles'

interface RequireAuthProps {
  /** Roles allowed to see this page. Omit to allow any signed-in user. */
  roles?: UserRole[]
  children: ReactNode
}

/**
 * Route guard. This only decides which screens to show: the Laravel API still
 * checks every request, so hiding a page here is a convenience, not security.
 */
export function RequireAuth({ roles, children }: RequireAuthProps) {
  const { status, user, lastUserId } = useAuth()
  const location = useLocation()
  const { t } = useI18n()

  if (status === 'loading') {
    return (
      <p role="status" className="py-16 text-center text-neutral-600">
        {t('common.loading')}
      </p>
    )
  }

  if (status === 'guest' || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname, userId: lastUserId }} />
  }

  if (user.must_change_password) return <ChooseOwnPassword user={user} />

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={homePathFor[user.role]} replace />
  }

  return children
}
