'use client'

import { Suspense, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Home } from 'lucide-react'
import { AuthSplitLogin } from '@/components/auth-shell'
import type { AdminUser } from '@/context/AuthContext'
import { canRoleOpenPath, homePathForRole } from '@/lib/role-home'

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const usernameRef = useRef<HTMLInputElement>(null)

  const handleSuccess = (user: AdminUser) => {
    const next = searchParams.get('next')
    const target = user.role === 'section'
      ? '/'
      : next && canRoleOpenPath(user.role, next) ? next : homePathForRole(user.role)
    router.push(target)
  }

  return (
    <main className="min-h-screen bg-background">
      <AuthSplitLogin
        eyebrow="Portal Otorisasi Resmi"
        title={
          <>
            Selamat Datang <span className="text-primary">Kembali</span>
          </>
        }
        subtitle="Masuk untuk mengakses instrumen kendali ISMS ISO/IEC 27001, persetujuan dokumen berjenjang, dan tata kelola aset informasi."
        successSubtitle="Mengalihkan ke dashboard operasional…"
        onSuccess={handleSuccess}
        onBack={() => router.push('/')}
        usernameRef={usernameRef}
        topRight={
          <Link
            href="/"
            aria-label="Kembali ke Beranda"
            className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-2xs transition hover:bg-secondary active:scale-95 cursor-pointer"
          >
            <Home className="size-3.5 text-primary" />
            <span>Beranda Portal</span>
          </Link>
        }
      />
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" />}>
      <LoginContent />
    </Suspense>
  )
}
