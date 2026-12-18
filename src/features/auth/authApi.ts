import { http } from '@/lib/http'

export interface AuthUser {
  id: string
  email: string
  displayName: string
  role: 'user' | 'admin'
  createdAt: string
}

export interface AuthResponse {
  token: string
  user: AuthUser
}

export async function register(input: {
  email: string
  password: string
  displayName: string
}): Promise<AuthResponse> {
  const res = await http.post<AuthResponse>('/.netlify/functions/auth-register', input)
  return res.data
}

export async function login(input: { email: string; password: string }): Promise<AuthResponse> {
  const res = await http.post<AuthResponse>('/.netlify/functions/auth-login', input)
  return res.data
}

export async function me(): Promise<AuthUser> {
  const res = await http.get<{ user: AuthUser }>('/.netlify/functions/auth-me')
  return res.data.user
}
