// context/AuthContext.tsx
'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'
import { API_BASE_PATH } from '@/lib/config'
import type { LoginAccountType, LoginScope } from '@/lib/login-scope'

// 'approver': only "Persetujuan Saya" — never an admin (see sessionUser below).
export type AdminRole = 'ism_admin' | 'lobby' | 'security' | 'approver' | 'it' | 'section'

export type AdminUser = {
  id: number
  username: string
  email: string | null
  role: AdminRole
  department?: string | null
  department_id?: number | null
  section_id?: number | null
}

type LoginResult = { success: true; user: AdminUser } | { success: false; message: string }

type AuthContextValue = {
  /** An admin is logged in (ISM Admin, Lobby or Security) — false for an Approver account. */
  isLoggedIn: boolean
  /** The logged-in admin; null for an Approver account, so every admin screen treats it as a guest. */
  adminUser: AdminUser | null
  /** Whoever is logged in, an Approver account included ("Persetujuan Saya", the navbar's logout). */
  sessionUser: AdminUser | null
  isLoading: boolean
  login: (username: string, password: string, scope: LoginScope, accountType?: LoginAccountType) => Promise<LoginResult>
  logout: () => Promise<void>
  checkAuth: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [sessionUser, setAdminUser] = useState<AdminUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const adminUser = sessionUser && sessionUser.role !== 'approver' ? sessionUser : null

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_PATH}/api/auth/me`, { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setAdminUser(data.admin)
      } else {
        setAdminUser(null)
      }
    } catch {
      setAdminUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  // Proactively detect an expired/revoked session instead of waiting for the next full page load. Clearing it drops admin-only views back to their login gate.
  useEffect(() => {
    if (!sessionUser) return
    const interval = setInterval(checkAuth, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [sessionUser, checkAuth])

  const login = useCallback(async (username: string, password: string, scope: LoginScope, accountType?: LoginAccountType): Promise<LoginResult> => {
    try {
      const res = await fetch(`${API_BASE_PATH}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          departmentId: scope.departmentId,
          sectionId: scope.sectionId,
          accountType,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        const user = data.admin as AdminUser
        setAdminUser(user)
        return { success: true, user }
      }
      return { success: false, message: data.message ?? 'Login gagal.' }
    } catch {
      return { success: false, message: 'Tidak dapat menghubungi server.' }
    }
  }, [])

  const logout = useCallback(async () => {
    await fetch(`${API_BASE_PATH}/api/auth/logout`, { method: 'POST' })
    setAdminUser(null)
    router.replace('/')
  }, [router])

  const value = useMemo<AuthContextValue>(
    () => ({
      isLoggedIn: adminUser !== null,
      adminUser,
      sessionUser,
      isLoading,
      login,
      logout,
      checkAuth,
    }),
    [adminUser, sessionUser, isLoading, login, logout, checkAuth]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>')
  }
  return ctx
}
