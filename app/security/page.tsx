// app/security/page.tsx

'use client'

import { Suspense, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { KioskTheme } from '@/components/kiosk/KioskTheme'
import { LobbyView } from '@/components/kiosk/LobbyView'
import { homePathForRole } from '@/lib/role-home'

function SecurityContent() {
  const router = useRouter()
  const { adminUser, isLoading } = useAuth()

  const canAccess = adminUser?.role === 'lobby' || adminUser?.role === 'security' || adminUser?.role === 'ism_admin'

  useEffect(() => {
    if (isLoading) return
    if (!adminUser) {
      router.replace('/login?next=/security')
      return
    }
    const allowed = adminUser.role === 'lobby' || adminUser.role === 'security' || adminUser.role === 'ism_admin'
    if (!allowed) router.replace(homePathForRole(adminUser.role))
  }, [isLoading, adminUser, router])

  if (isLoading) return <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Memuat...</div>

  if (canAccess) return <LobbyView station="security" />

  return null
}

export default function SecurityPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Memuat...</div>}>
      <KioskTheme station="security" />
      <SecurityContent />
    </Suspense>
  )
}
