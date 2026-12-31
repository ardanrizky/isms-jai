// app/security/page.tsx

'use client'

import { Suspense, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { KioskTheme } from '@/components/kiosk/KioskTheme'
import { LobbyView } from '@/components/kiosk/LobbyView'

function SecurityContent() {
  const router = useRouter()
  const { adminUser, isLoading } = useAuth()

  useEffect(() => {
    if (!isLoading && !adminUser) router.replace('/login?next=/security')
  }, [isLoading, adminUser, router])

  if (isLoading) return <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Memuat...</div>

  const canAccess = adminUser?.role === 'lobby' || adminUser?.role === 'security' || adminUser?.role === 'ism_admin'

  if (canAccess) return <LobbyView station="security" />

  if (!adminUser) return null

  return <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Akun tidak memiliki akses ke Security.</div>
}

export default function SecurityPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Memuat...</div>}>
      <KioskTheme station="security" />
      <SecurityContent />
    </Suspense>
  )
}
