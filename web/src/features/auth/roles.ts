import type { UserRole } from '../../types/user'

/** Each role's home page after signing in. */
export const homePathFor: Record<UserRole, string> = {
  main_admin: '/admin',
  sub_admin: '/admin',
  teacher: '/teacher',
  guardian: '/parent',
}

export const roleLabel: Record<UserRole, string> = {
  main_admin: 'Main Admin',
  sub_admin: 'Sub-admin',
  teacher: 'Teacher',
  guardian: 'Parent / Guardian',
}

/** Both administrator roles use the Administration panel. */
export const adminRoles: UserRole[] = ['main_admin', 'sub_admin']
