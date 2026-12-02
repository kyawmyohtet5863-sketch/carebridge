import { apiRequest } from '../../api/client'
import type { User } from '../../types/user'

export interface LoginResponse {
  data: { token: string; user: User }
}

export function login(email: string, password: string) {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
  })
}
