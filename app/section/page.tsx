// app/section/page.tsx

'use client'

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, LogOut, Plus, RefreshCw, UserCheck } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { API_BASE_PATH } from '@/lib/config'
import { inputClass, labelClass, type Registration } from '@/components/kiosk/kiosk-shared'
import { CompanionsField, VisitDateField, formatVisitDate, type CompanionInput } from '@/components/kiosk/guest-form-fields'
import { todayVisitDate } from '@/lib/visit-date'
import { homePathForRole } from '@/lib/role-home'

type GuestType = 'visitor' | 'vendor' | 'affiliate'
const GUEST_TYPES: { value: GuestType; label: string }[] = [
  { value: 'visitor', label: 'Visitor' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'affiliate', label: 'Affiliate' },
]

function statusLabel(r: Registration) {
  if (r.stage === 'pending_approval') return { text: 'Menunggu verifikasi Security', cls: 'bg-[#fff3d6] text-[#8a6100]' }
  if (r.stage === 'closed') return { text: 'Selesai', cls: 'bg-secondary text-muted-foreground' }
  return { text: 'Aktif / di dalam area', cls: 'bg-[#dff5e6] text-[#1a6e3a]' }
}

function SectionContent() {
  const router = useRouter()
  const { adminUser, sessionUser, isLoading, logout } = useAuth()

  const [guestType, setGuestType] = useState<GuestType>('visitor')
  const [fullName, setFullName] = useState('')
  const [idCard, setIdCard] = useState('')
  const [picJai, setPicJai] = useState('')
  const [purpose, setPurpose] = useState('')
  const [companyRemark, setCompanyRemark] = useState('')
  const [visitDate, setVisitDate] = useState(() => todayVisitDate())
  const [companions, setCompanions] = useState<CompanionInput[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [rows, setRows] = useState<Registration[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [sectionName, setSectionName] = useState('')

  useEffect(() => {
    if (!isLoading && !sessionUser) router.replace('/login?next=/section')
    else if (sessionUser && sessionUser.role !== 'section') router.replace(homePathForRole(sessionUser.role))
  }, [isLoading, sessionUser, router])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/vendor-registrations?sort=newest`, { cache: 'no-store', credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message ?? 'Gagal memuat daftar tamu.')
      setRows(data.registrations ?? [])
      setListError(null)
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal memuat daftar tamu.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (adminUser?.role === 'section') void load()
  }, [adminUser, load])

  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible' && adminUser?.role === 'section') void load(true) }, 15_000)
    return () => window.clearInterval(timer)
  }, [adminUser, load])

  useEffect(() => {
    if (adminUser?.role !== 'section') return
    fetch(`${API_BASE_PATH}/api/departments`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { departments?: { id: number; name: string; sections: { id: number; name: string }[] }[] } | null) => {
        const dept = data?.departments?.find((d) => d.id === adminUser.department_id)
        const sec = dept?.sections.find((s) => s.id === adminUser.section_id)
        setSectionName([dept?.name, sec?.name].filter(Boolean).join(' / '))
      })
      .catch(() => {})
  }, [adminUser])

  const isAffiliate = guestType === 'affiliate'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/vendor-registrations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          guestType,
          fullName,
          idCard,
          picJai,
          purpose,
          companyRemark,
          visitDate,
          companions: companions.map((c) => ({ name: c.name, idNo: c.idNo })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message ?? 'Gagal menyimpan pendaftaran.')
      setNotice(`Pre-registrasi "${data.registration?.full_name ?? fullName}" tersimpan dan diteruskan ke Security.`)
      setFullName('')
      setIdCard('')
      setPicJai('')
      setPurpose('')
      setCompanyRemark('')
      setCompanions([])
      setVisitDate(todayVisitDate())
      await load(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pendaftaran.')
    } finally {
      setSubmitting(false)
    }
  }

  if (isLoading || (sessionUser && sessionUser.role !== 'section')) {
    return <div className="grid min-h-[50vh] place-items-center text-sm text-muted-foreground">Memuat...</div>
  }
  if (!adminUser) return null
  if (adminUser.role !== 'section') return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><UserCheck className="size-5" /></span>
          <div>
            <p className="text-sm font-bold text-foreground">Section {sectionName || adminUser.username}</p>
            <p className="text-xs text-muted-foreground">Pre-registrasi tamu Visitor, Vendor, dan Affiliate</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-secondary">
            <RefreshCw className="size-3.5" />Muat Ulang
          </button>
          <button type="button" onClick={() => void logout()} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-secondary">
            <LogOut className="size-3.5" />Logout
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <form onSubmit={submit} className="h-fit rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-foreground"><Plus className="size-4 text-primary" />Registrasi Tamu Baru</h2>
          <div className="space-y-3">
            <div>
              <span className={labelClass}>Tipe Tamu</span>
              <div role="group" aria-label="Tipe tamu" className="grid grid-cols-3 gap-1 rounded-xl border border-border/70 bg-secondary/50 p-1">
                {GUEST_TYPES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={guestType === option.value}
                    onClick={() => setGuestType(option.value)}
                    className={`rounded-lg px-2 py-2 text-xs font-bold transition ${guestType === option.value ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-card hover:text-foreground'}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className={labelClass}>Nama Lengkap</span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className={inputClass} placeholder="Nama tamu utama" />
            </label>
            {!isAffiliate && (
              <>
                <label className="block">
                  <span className={labelClass}>Kartu Identitas (KTP / SIM / Paspor / Lainnya)</span>
                  <input value={idCard} onChange={(e) => setIdCard(e.target.value)} required className={inputClass} placeholder="Nomor identitas" />
                </label>
                <label className="block">
                  <span className={labelClass}>PIC JAI yang Ditemui</span>
                  <input value={picJai} onChange={(e) => setPicJai(e.target.value)} required className={inputClass} placeholder="Nama PIC JAI" />
                </label>
              </>
            )}
            <label className="block">
              <span className={labelClass}>Tujuan</span>
              <input value={purpose} onChange={(e) => setPurpose(e.target.value)} required className={inputClass} placeholder="Tujuan kunjungan" />
            </label>
            <label className="block">
              <span className={labelClass}>Keterangan (Perusahaan)</span>
              <input value={companyRemark} onChange={(e) => setCompanyRemark(e.target.value)} required className={inputClass} placeholder="Nama perusahaan / instansi" />
            </label>
            <div>
              <span className={labelClass}>Tanggal Kunjungan</span>
              <VisitDateField value={visitDate} onChange={setVisitDate} />
            </div>
            <CompanionsField value={companions} onChange={setCompanions} />
            {error && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">{error}</p>}
            {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-700">{notice}</p>}
            <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {submitting ? 'Menyimpan...' : 'Daftarkan Tamu'}
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-foreground">Daftar Tamu Section</h2>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">{rows.length} tamu</span>
          </div>
          {listError && <p className="mb-3 rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">{listError}</p>}
          {loading && <p className="py-10 text-center text-sm text-muted-foreground">Memuat...</p>}
          {!loading && rows.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Belum ada tamu yang didaftarkan untuk section ini.</p>}
          {!loading && rows.length > 0 && (
            <ul className="space-y-2.5">
              {rows.map((r) => {
                const status = statusLabel(r)
                return (
                  <li key={r.id} className="rounded-xl border border-border/70 bg-secondary/20 px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-foreground">{r.full_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.guest_type ? r.guest_type[0].toUpperCase() + r.guest_type.slice(1) : 'Tamu'} · {r.company_remark}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${status.cls}`}>{status.text}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Tujuan: <span className="text-foreground">{r.purpose}</span>
                      {r.pic_jai && r.pic_jai !== '-' && <> · PIC: <span className="text-foreground">{r.pic_jai}</span></>}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {r.visit_date ? <>Jadwal: <span className="font-semibold text-foreground">{formatVisitDate(r.visit_date)}</span></> : 'Kunjungan hari ini'}
                      {(r.companions?.length ?? 0) > 0 && <> · +{r.companions?.length} orang</>}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SectionPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[50vh] place-items-center text-sm text-muted-foreground">Memuat...</div>}>
      <SectionContent />
    </Suspense>
  )
}
