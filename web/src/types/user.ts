export type UserRole = 'admin' | 'teacher' | 'guardian'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
}
