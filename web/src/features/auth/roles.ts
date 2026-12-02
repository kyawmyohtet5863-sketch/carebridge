import type { UserRole } from '../../types/user'

/** Each role's home page after signing in. */
export const homePathFor: Record<UserRole, string> = {
  admin: '/admin',
  teacher: '/teacher',
  guardian: '/parent',
}

export const roleLabel: Record<UserRole, string> = {
  admin: 'Administrator',
  teacher: 'Teacher',
  guardian: 'Parent / Guardian',
}
