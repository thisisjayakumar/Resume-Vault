import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getAuthToken, setAuthToken } from '@/lib/http'
import * as authApi from './authApi'

interface AuthContextValue {
  user: authApi.AuthUser | null
  loading: boolean
  login(email: string, password: string): Promise<void>
  register(email: string, password: string, displayName: string): Promise<void>
  logout(): void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<authApi.AuthUser | null>(null)
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()))

  useEffect(() => {
    let active = true
    if (!getAuthToken()) return
    authApi
      .me()
      .then((current) => {
        if (active) setUser(current)
      })
      .catch(() => {
        setAuthToken(null)
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async login(email, password) {
        const result = await authApi.login({ email, password })
        setAuthToken(result.token)
        setUser(result.user)
      },
      async register(email, password, displayName) {
        const result = await authApi.register({ email, password, displayName })
        setAuthToken(result.token)
        setUser(result.user)
      },
      logout() {
        setAuthToken(null)
        setUser(null)
      },
    }),
    [user, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
