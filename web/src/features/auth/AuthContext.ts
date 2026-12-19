import { createContext, useContext } from 'react'
import type { User } from '../../types/user'

export type AuthStatus = 'loading' | 'authenticated' | 'guest'

export interface AuthContextValue {
  status: AuthStatus
  user: User | null
  token: string | null
  /** Who was last signed in on this page. Stays after their session ends, so the next person does not land on their page. */
  lastUserId: string | null
  signIn: (email: string, password: string) => Promise<User>
  signOut: () => Promise<void>
  /** Show a change the server has just saved, without asking for the user again. */
  updateUser: (changes: Partial<Pick<User, 'theme' | 'must_change_password'>>) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
