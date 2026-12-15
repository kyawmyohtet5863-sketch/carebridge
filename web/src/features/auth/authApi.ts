import { apiRequest } from '../../api/client'
import type { User } from '../../types/user'
import { deviceName } from './deviceName'

export interface LoginResponse {
  data: { token: string; user: User }
}

export function login(email: string, password: string) {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password, device_name: deviceName() },
  })
}

export function fetchCurrentUser(token: string) {
  return apiRequest<{ data: User }>('/me', { token })
}

export function logout(token: string) {
  return apiRequest<null>('/auth/logout', { method: 'POST', token })
}
