import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { authApi, setAccessToken, type User, type Role } from '../api/client'

interface AuthUser {
  id: string; empId: string; name: string; role: Role; department: string
}

interface AuthContextValue {
  user:    AuthUser | null
  loading: boolean
  login:   (empId: string, password: string) => Promise<void>
  logout:  () => Promise<void>
  isAdmin: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,    setUser]    = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  // On mount — try to refresh session silently
  useEffect(() => {
    authApi.refresh()
      .then(({ accessToken }) => {
        setAccessToken(accessToken)
        return authApi.me()
      })
      .then(me => setUser({ id: me.id, empId: me.empId, name: me.name, role: me.role, department: me.department }))
      .catch(() => { setAccessToken(null); setUser(null) })
      .finally(() => setLoading(false))
  }, [])

  // Listen for forced logout (401 with no refresh)
  useEffect(() => {
    const handle = () => { setUser(null); setAccessToken(null) }
    window.addEventListener('auth:logout', handle)
    return () => window.removeEventListener('auth:logout', handle)
  }, [])

  const login = useCallback(async (empId: string, password: string) => {
    const data = await authApi.login(empId, password)
    setAccessToken(data.accessToken)
    setUser(data.user)
  }, [])

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {})
    setAccessToken(null)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
