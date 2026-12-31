// components/auth-shell.tsx
//
// Corporate Authentication Screen (PT. Jatim Autocomp Indonesia)
// Shared between the /login page, admin login modal, and Kiosk stations.
// Balanced Japanese Industrial aesthetic: warm portal background,
// authentic Yazaki duotone branding, and a crisp elevated card container.
'use client'

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  LockKeyhole,
  QrCode,
  User,
  Users,
} from 'lucide-react'
import { useAuth, type AdminUser } from '@/context/AuthContext'
import { API_BASE_PATH } from '@/lib/config'
import type { LoginAccountType } from '@/lib/login-scope'
import { welcomeAdmin, WELCOME_COVERED_MS } from '@/components/admin-welcome'
import { SignalGrid } from '@/components/backgrounds'

// ─── Styles ───

function AuthStyles() {
  return (
    <style>{`
      @keyframes auth-kenburns {
        from { transform: scale(1.04) translate3d(0, 0, 0); }
        to { transform: scale(1.12) translate3d(-1.5%, -1%, 0); }
      }
      @keyframes auth-rise {
        from { opacity: 0; transform: translateY(14px); }
        to { opacity: 1; transform: none; }
      }
      @keyframes auth-msg-in {
        from { opacity: 0; transform: translateY(10px); filter: blur(3px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      @keyframes auth-progress {
        from { transform: scaleX(0); }
        to { transform: scaleX(1); }
      }
      @keyframes auth-pop {
        0% { opacity: 0; transform: scale(.92); }
        100% { opacity: 1; transform: scale(1); }
      }
      @keyframes auth-circle {
        from { stroke-dashoffset: 152; }
        to { stroke-dashoffset: 0; }
      }
      @keyframes auth-check {
        from { stroke-dashoffset: 40; }
        to { stroke-dashoffset: 0; }
      }
      .auth-kenburns { animation: auth-kenburns 24s ease-in-out infinite alternate; }
      .auth-rise { animation: auth-rise .45s cubic-bezier(.22, 1, .36, 1) both; }
      .auth-msg-in { animation: auth-msg-in .55s cubic-bezier(.22, 1, .36, 1) both; }
      .auth-progress { transform-origin: left; animation: auth-progress var(--auth-rotate, 5s) linear both; }
      .auth-success { animation: auth-pop .3s cubic-bezier(.34, 1.56, .64, 1) both; }
      .auth-success-circle { stroke: var(--p-600); stroke-width: 3; stroke-dasharray: 152; stroke-dashoffset: 152; animation: auth-circle .55s ease-out .1s forwards; }
      .auth-success-check { stroke: var(--primary); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 40; stroke-dashoffset: 40; animation: auth-check .32s ease-out .6s forwards; }
      @media (prefers-reduced-motion: reduce) {
        .auth-kenburns, .auth-rise, .auth-msg-in, .auth-progress { animation: none; }
      }
    `}</style>
  )
}

// ─── Brand Telemetry Panel ───

type Stats = { documents: number; proceduresApproved: number; visitsTotal: number; specialAreaApproved: number; photoApproved: number }

type DepartmentsResponse = {
  departments: { id: number; name: string; sections: { id: number; name: string }[] }[]
}

type SelectOption = { value: string; label: string; shortLabel?: string }

function CustomSelect({
  id,
  value,
  options,
  onChange,
  disabled = false,
  align = 'left',
}: {
  id: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  disabled?: boolean
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = options[selectedIndex]

  useEffect(() => {
    if (!open) return
    const handleOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  useEffect(() => {
    if (!open) return
    const active = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    active?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  const openList = () => {
    if (disabled) return
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }

  const selectValue = (next: string) => {
    onChange(next)
    setOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) openList()
      else setActiveIndex((index) => Math.min(index + 1, options.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) openList()
      else setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Home') {
      if (open) {
        event.preventDefault()
        setActiveIndex(0)
      }
    } else if (event.key === 'End') {
      if (open) {
        event.preventDefault()
        setActiveIndex(Math.max(options.length - 1, 0))
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) openList()
      else if (options[activeIndex]) selectValue(options[activeIndex].value)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
    } else if (event.key === 'Tab' && open) {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-activedescendant={open && options.length > 0 ? `${id}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 text-left text-xs sm:text-sm font-medium text-foreground shadow-2xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
      >
        <span className="min-w-0 flex-1 truncate" title={selected?.label ?? '-'}>{selected?.shortLabel ?? selected?.label ?? '-'}</span>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180 text-primary' : ''}`} />
      </button>

      <ul
        ref={listRef}
        id={`${id}-listbox`}
        role="listbox"
        aria-labelledby={id}
        aria-hidden={!open}
        className={`absolute z-30 mt-1.5 max-h-60 min-w-full w-max max-w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg shadow-black/10 transition-all duration-150 ease-out ${
          align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
        } ${
          open
            ? 'pointer-events-auto visible translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none invisible -translate-y-1 scale-[0.98] opacity-0'
        }`}
      >
        {options.length === 0 ? (
          <li className="px-3 py-2 text-xs text-muted-foreground">Tidak ada pilihan</li>
        ) : options.map((option, index) => {
          const isSelected = option.value === value
          const isActive = index === activeIndex
          return (
            <li
              key={option.value}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={isSelected}
              data-index={index}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectValue(option.value)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs sm:text-sm transition-colors ${
                isSelected
                  ? 'bg-primary/10 font-semibold text-primary'
                  : isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-foreground'
              }`}
            >
              <span className="whitespace-normal">{option.label}</span>
              {isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const MESSAGES = [
  { icon: FileCheck2, title: 'Dokumen Terkendali', body: 'Prosedur, form, dan standar ISMS selalu tersedia dalam revisi terbaru.' },
  { icon: QrCode, title: 'Pengesahan Elektronik (E-Sign)', body: 'Approver menandatangani dengan QR Code terenkripsi langsung dari email & portal.' },
  { icon: Users, title: 'Akses & Gatepass Tercatat', body: 'Tamu, vendor, dan izin area special terekam terpadu di Security.' },
] as const

const ROTATE_MS = 5000
const nf = new Intl.NumberFormat('id-ID')

function BrandPanel({ kiosk }: { kiosk: boolean }) {
  const [index, setIndex] = useState(0)
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    fetch(`${API_BASE_PATH}/api/home-stats`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(setStats)
      .catch(() => setStats(null))
  }, [])

  const message = MESSAGES[index]
  const Icon = message.icon
  const statItems: [string, number | undefined][] = [
    ['Dokumen Terkendali', stats?.documents],
    ['Telah Disahkan', stats?.proceduresApproved],
    ['Tamu & Kunjungan', stats?.visitsTotal],
  ]

  return (
    <aside className="relative isolate flex min-h-[250px] flex-col overflow-hidden bg-[color:var(--p-950)] text-white lg:min-h-0 border-b lg:border-b-0 lg:border-r border-border">
      {/* Building photo in a duotone of the theme */}
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        <img
          src={`${API_BASE_PATH}/images/yazaki-building.jpg`}
          alt=""
          className="auth-kenburns size-full object-cover grayscale contrast-125"
        />
        <div
          className="absolute inset-0 mix-blend-multiply"
          style={{ background: 'linear-gradient(150deg, var(--primary) 0%, var(--p-900) 55%, var(--p-950) 100%)' }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 60% at 85% 10%, color-mix(in oklch, var(--accent) 35%, transparent), transparent 60%), linear-gradient(to top, color-mix(in oklch, var(--p-950) 92%, transparent) 0%, transparent 60%)',
          }}
        />
        <SignalGrid
          color="#93c5fd"
          anchor="left"
          speed={0.4}
          opacity={0.35}
          gridStep={20}
          squareSize={7}
          className="mix-blend-screen pointer-events-none"
        />
      </div>

      {/* Top: Brand Badge */}
      <div className="flex items-center gap-3 p-6 lg:p-10">
        <span className="rounded-xl bg-white px-3 py-1.5 shadow-md">
          <img src={`${API_BASE_PATH}/images/yazaki-logo.jpg`} alt="Yazaki" className="h-5 w-auto" />
        </span>
        <span className="font-mono text-[11px] font-bold text-white/80 tracking-wide">
          ISMS {kiosk ? 'Kiosk' : 'Portal'} · PT. JAI
        </span>
      </div>

      {/* Middle: Statement & Telemetry */}
      <div className="hidden flex-1 flex-col justify-center px-10 lg:flex xl:px-14">
        <div className="inline-flex items-center gap-2 self-start rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
          <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
          ISO/IEC 27001 Certified System
        </div>
        <h2 className="mt-4 max-w-[32rem] font-display text-[clamp(2.1rem,3.2vw,3.2rem)] font-bold tracking-tight text-white leading-[1.1]">
          Keamanan Informasi, Dijaga Bersama.
        </h2>
        <p className="mt-2.5 text-xs sm:text-sm text-white/80 max-w-md leading-relaxed">
          Sistem manajemen terintegrasi untuk perlindungan aset informasi dan kepatuhan standar industri internasional PT. Jatim Autocomp Indonesia.
        </p>

        {/* Realtime Telemetry Panel */}
        <div className="mt-8 max-w-[30rem] rounded-2xl border border-white/15 bg-white/10 p-4.5 backdrop-blur-md shadow-xs">
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/15">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/90">
              Realtime Telemetry
            </span>
            <span className="font-mono text-[9.5px] text-white/60">
              PT. JAI Network
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {statItems.map(([label, value]) => (
              <div key={label}>
                <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-white">
                  {value === undefined ? '—' : nf.format(value)}
                </p>
                <p className="mt-1 text-[11px] text-white/70 leading-tight">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom: Rotating Messages */}
      <div className="mt-auto p-6 pt-0 lg:p-10 xl:px-14">
        <div key={index} className="auth-msg-in flex max-w-[30rem] items-start gap-3">
          <span className="grid size-9 flex-none place-items-center rounded-xl bg-white/15 border border-white/20 text-white">
            <Icon className="size-4" />
          </span>
          <div>
            <p className="text-[14px] font-bold text-white">{message.title}</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-white/70">{message.body}</p>
          </div>
        </div>
        <div className="mt-4 flex max-w-[30rem] gap-2" aria-hidden>
          {MESSAGES.map((m, i) => (
            <button
              key={m.title}
              type="button"
              tabIndex={-1}
              onClick={() => setIndex(i)}
              className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20 cursor-pointer"
            >
              {i === index && (
                <span
                  className="auth-progress block h-full bg-white"
                  style={{ '--auth-rotate': `${ROTATE_MS}ms` } as React.CSSProperties}
                />
              )}
              {i < index && <span className="block h-full bg-white/70" />}
            </button>
          ))}
        </div>
      </div>
    </aside>
  )
}

// ─── Main AuthSplitLogin Component ───

export function AuthSplitLogin({
  kiosk = false,
  eyebrow,
  title,
  subtitle,
  successSubtitle,
  onSuccess,
  onBack,
  topRight,
  usernameRef,
}: {
  kiosk?: boolean
  eyebrow: string
  title: ReactNode
  subtitle: string
  successSubtitle: string
  onSuccess: (user: AdminUser) => void
  onBack?: () => void
  topRight?: ReactNode
  usernameRef?: React.RefObject<HTMLInputElement | null>
}) {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [departments, setDepartments] = useState<DepartmentsResponse['departments']>([])
  const [accountType, setAccountType] = useState<LoginAccountType>('section')
  const [departmentId, setDepartmentId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const timer = useRef<number | null>(null)

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])

  useEffect(() => {
    fetch(`${API_BASE_PATH}/api/departments`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DepartmentsResponse | null) => setDepartments(data?.departments ?? []))
      .catch(() => setDepartments([]))
  }, [])

  const selectedDepartment = departments.find((d) => String(d.id) === departmentId)
  const requiresSection = (selectedDepartment?.sections.length ?? 0) > 0

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (accountType === 'section' && (!departmentId || (requiresSection && !sectionId))) {
      setError(departmentId ? 'Pilih section terlebih dahulu.' : 'Pilih departemen terlebih dahulu.')
      return
    }
    setSubmitting(true)
    const isSection = accountType === 'section'
    const result = await login(
      username,
      password,
      {
        departmentId: isSection ? Number(departmentId) : null,
        sectionId: isSection && requiresSection ? Number(sectionId) : null,
      },
      accountType
    )
    setSubmitting(false)
    if (result.success) {
      setSuccess(true)
      welcomeAdmin(username)
      timer.current = window.setTimeout(() => {
        onSuccess(result.user)
        setSuccess(false)
        setUsername('')
        setPassword('')
      }, WELCOME_COVERED_MS)
    } else {
      setError(result.message)
    }
  }

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-background lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <AuthStyles />
      <BrandPanel kiosk={kiosk} />

      {/* Right Form Section: Clean Elevated Card on Warm Canvas */}
      <section className="relative flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-12 xl:px-16 overflow-hidden">
        <SignalGrid color="var(--primary)" opacity={0.08} speed={0.3} anchor="right" squareSize={6} gridStep={24} />
        {topRight && <div className="absolute right-5 top-5 z-20">{topRight}</div>}

        <div className="auth-rise mx-auto my-auto w-full max-w-[440px]">
          {/* Crisp Elevated Card Container */}
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs">
            {success ? (
              <div className="auth-success flex flex-col items-center gap-3 py-10 text-center">
                <svg viewBox="0 0 52 52" className="size-16">
                  <circle className="auth-success-circle" cx="26" cy="26" r="24" fill="none" />
                  <path className="auth-success-check" fill="none" d="M14 27l7 7 16-16" />
                </svg>
                <p className="font-display text-2xl font-bold text-foreground">
                  Login berhasil{username ? `, ${username}` : ''}
                </p>
                <p className="text-xs font-mono text-muted-foreground">{successSubtitle}</p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <span className="size-1.5 rounded-full bg-primary" />
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                    {eyebrow}
                  </p>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                  Selamat Datang Kembali
                </h1>
                <p className="mt-1.5 text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
                  {subtitle}
                </p>

                <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
                  {/* Jenis Akun */}
                  <div className="space-y-1.5 text-left">
                    <label htmlFor={kiosk ? 'klf-account-type' : 'lm-account-type'} className="block text-xs font-bold text-foreground">
                      Jenis Akun
                    </label>
                    <CustomSelect
                      id={kiosk ? 'klf-account-type' : 'lm-account-type'}
                      value={accountType}
                      onChange={(next) => {
                        setAccountType(next as LoginAccountType)
                        setError(null)
                      }}
                      options={[
                        { value: 'section', label: 'Departemen / Section' },
                        { value: 'admin_isms', label: 'Admin ISMS' },
                        { value: 'admin_security', label: 'Security' },
                        { value: 'admin_it', label: 'Admin IT' },
                        { value: 'approver', label: 'Approver' },
                      ]}
                    />
                  </div>

                  {accountType === 'section' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1.5 text-left">
                        <label htmlFor={kiosk ? 'klf-department' : 'lm-department'} className="block text-xs font-bold text-foreground">
                          Departemen
                        </label>
                        <CustomSelect
                          id={kiosk ? 'klf-department' : 'lm-department'}
                          value={departmentId}
                          onChange={(next) => {
                            setDepartmentId(next)
                            setSectionId('')
                            setError(null)
                          }}
                          options={[
                            { value: '', label: 'Pilih departemen' },
                            ...departments.map((department) => ({ value: String(department.id), label: department.name })),
                          ]}
                        />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label htmlFor={kiosk ? 'klf-section' : 'lm-section'} className="block text-xs font-bold text-foreground">
                          Section
                        </label>
                        <CustomSelect
                          id={kiosk ? 'klf-section' : 'lm-section'}
                          value={sectionId}
                          onChange={setSectionId}
                          disabled={!departmentId || !requiresSection}
                          align="right"
                          options={
                            !departmentId
                              ? [{ value: '', label: 'Pilih departemen dulu' }]
                              : !requiresSection
                                ? [{ value: '', label: 'Tanpa sub-section' }]
                                : [
                                    { value: '', label: 'Pilih section' },
                                    ...(selectedDepartment?.sections ?? []).map((section) => ({ value: String(section.id), label: section.name })),
                                  ]
                          }
                        />
                      </div>
                    </div>
                  )}

                  {/* Username Boxed Input */}
                  <div className="space-y-1.5 text-left">
                    <label
                      htmlFor={kiosk ? 'klf-username' : 'lm-username'}
                      className="block text-xs font-bold text-foreground"
                    >
                      Username Akun
                    </label>
                    <div className="group relative flex items-center rounded-xl border border-border bg-card transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 shadow-2xs">
                      <div className="grid size-10 place-items-center text-muted-foreground group-focus-within:text-primary shrink-0">
                        <User className="size-4" />
                      </div>
                      <input
                        id={kiosk ? 'klf-username' : 'lm-username'}
                        ref={usernameRef}
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        autoFocus={kiosk}
                        autoComplete="username"
                        placeholder="Masukkan username akun"
                        className="h-10 w-full bg-transparent pr-4 text-xs sm:text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground/50"
                      />
                    </div>
                  </div>

                  {/* Password Boxed Input */}
                  <div className="space-y-1.5 text-left">
                    <label
                      htmlFor={kiosk ? 'klf-password' : 'lm-password'}
                      className="block text-xs font-bold text-foreground"
                    >
                      Kata Sandi (Password)
                    </label>
                    <div className="group relative flex items-center rounded-xl border border-border bg-card transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 shadow-2xs">
                      <div className="grid size-10 place-items-center text-muted-foreground group-focus-within:text-primary shrink-0">
                        <KeyRound className="size-4" />
                      </div>
                      <input
                        id={kiosk ? 'klf-password' : 'lm-password'}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        placeholder="••••••••••••"
                        onKeyUp={(e) => setCapsLock(e.getModifierState('CapsLock'))}
                        className="h-10 w-full bg-transparent pr-10 text-xs sm:text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground/50"
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-2 grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </button>
                    </div>
                    {capsLock && (
                      <p className="mt-1 text-[11px] font-mono font-medium text-amber-600 dark:text-amber-400">
                        ▲ Peringatan: Caps Lock sedang aktif
                      </p>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs leading-relaxed text-destructive font-medium"
                    >
                      <AlertCircle className="mt-0.5 size-4 flex-none" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Clean Primary Button */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="group relative flex h-11 w-full items-center justify-between rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground shadow-2xs transition hover:bg-primary/90 active:scale-[0.99] disabled:opacity-60 cursor-pointer mt-1"
                  >
                    <span className="flex items-center gap-2">
                      {submitting ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          <span>Memverifikasi kredensial...</span>
                        </>
                      ) : (
                        <>
                          <LockKeyhole className="size-3.5 text-primary-foreground/80" />
                          <span>Masuk ke Sistem</span>
                        </>
                      )}
                    </span>
                    <span className="flex items-center gap-1 rounded-md border border-primary-foreground/20 bg-primary-foreground/10 px-2 py-0.5 font-mono text-[9.5px] text-primary-foreground/90">
                      <span>Enter</span>
                      <span className="font-sans">↵</span>
                    </span>
                  </button>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <a
                      href={`${API_BASE_PATH}/reset-password`}
                      className="font-medium text-muted-foreground hover:text-primary transition underline underline-offset-4"
                    >
                      Lupa kata sandi?
                    </a>
                  </div>
                </form>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground font-mono">
                  <span className="flex items-center gap-1.5">
                    <LockKeyhole className="size-3 text-primary" />
                    {kiosk ? 'Perangkat Kiosk Resmi' : 'Internal · ISO/IEC 27001'}
                  </span>
                  <span>
                    Bantuan: <strong className="text-foreground">Admin IT / IAA</strong>
                  </span>
                </div>

                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground cursor-pointer active:scale-95"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Kembali ke portal</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
