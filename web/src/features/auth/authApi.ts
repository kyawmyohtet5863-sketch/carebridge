import { apiRequest } from '../../api/client'
import type { User } from '../../types/user'
import { deviceName } from './deviceName'

/** The sign-in ends after this many minutes without use (backend SignInLimit). */
export interface SessionInfo {
  idle_minutes: number
}

export interface LoginResponse {
  data: { token: string; user: User }
  session?: SessionInfo
}

export function login(email: string, password: string, remember: boolean) {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password, device_name: deviceName(), remember },
  })
}

export function fetchCurrentUser(token: string) {
  return apiRequest<{ data: User; session?: SessionInfo }>('/me', { token })
}

export function logout(token: string) {
  return apiRequest<null>('/auth/logout', { method: 'POST', token })
}
