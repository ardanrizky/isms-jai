// components/kiosk/guest-form-fields.tsx
//
// Pieces shared by the Security kiosk (LobbyView) forms:
// extra people on one registration, the "scheduled guests" banner and the
// KTP (identity card) check status.
'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, UserPlus, X } from 'lucide-react'
import { inputClass, labelClass, type CompanyHistory, type CompanyHistoryGroup, type Registration } from '@/components/kiosk/kiosk-shared'
import { MONTH_LABELS } from '@/lib/period-filter'

export type IdType = 'ktp' | 'sim' | 'paspor' | 'lainnya'

export function detectIdType(raw: string): IdType {
  const upper = (raw || '').trim().toUpperCase()
  if (upper.startsWith('SIM')) return 'sim'
  if (upper.startsWith('PASPOR') || upper.startsWith('PASSPORT')) return 'paspor'
  if (upper.startsWith('LAINNYA')) return 'lainnya'
  return 'ktp'
}

export function extractIdNumber(raw: string): string {
  const clean = (raw || '').trim()
  return clean.replace(/^(SIM|PASPOR|PASSPORT|LAINNYA)[:\s-]*/i, '')
}

export function formatIdCardValue(idType: IdType, idNumber: string): string {
  const clean = idNumber.trim()
  if (idType === 'sim') return `SIM: ${clean}`
  if (idType === 'paspor') return `Paspor: ${clean}`
  if (idType === 'lainnya') return clean ? `Lainnya: ${clean}` : 'Lainnya'
  return clean.replace(/\D/g, '')
}

export function validateGuestId(idType: IdType, idNumber: string, label = 'Nomor identitas'): string | null {
  const clean = idNumber.trim()
  if (idType === 'lainnya') return null
  if (!clean) return `${label} wajib diisi.`
  if (idType === 'ktp') {
    const digits = clean.replace(/\D/g, '')
    if (digits.length !== 16) {
      return `${label} (NIK KTP) harus tepat 16 digit angka (saat ini ${digits.length} digit).`
    }
  } else if (idType === 'sim') {
    const digits = clean.replace(/\D/g, '')
    if (digits.length < 12 || digits.length > 16) {
      return `${label} (SIM) harus 12 - 16 digit angka.`
    }
  } else if (idType === 'paspor') {
    if (clean.length < 6 || clean.length > 15) {
      return `${label} (Paspor) harus 6 - 15 karakter.`
    }
  }
  return null
}

export type CompanionInput = { name: string; idNo: string; idType?: IdType }

const ID_TYPE_OPTIONS: Array<{ value: IdType; label: string }> = [
  { value: 'ktp', label: 'KTP' },
  { value: 'sim', label: 'SIM' },
  { value: 'paspor', label: 'PASPOR' },
  { value: 'lainnya', label: 'LAINNYA' },
]

export function IdTypeSelector({
  value,
  onChange,
}: {
  value: IdType
  onChange: (type: IdType) => void
}) {
  return (
    <div role="group" aria-label="Jenis kartu identitas" className="grid w-full grid-cols-4 gap-1 rounded-xl border border-border/70 bg-secondary/50 p-1">
      {ID_TYPE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-w-0 rounded-lg px-1.5 py-1.5 text-[10px] font-bold leading-none tracking-wide transition ${
            value === option.value
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-card hover:text-foreground'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

const normalizeGuestName = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()

const normalizeGuestId = (idType: IdType | undefined, idNo: string) => {
  const clean = idNo.trim()
  if (!clean) return ''
  if (idType === 'lainnya') return clean.replace(/[\s-]/g, '').toUpperCase()
  return formatIdCardValue(idType ?? 'ktp', clean).replace(/[\s-]/g, '').toUpperCase()
}

export type GuestDuplicateDetail = {
  entryIndex: number
  who: string
  otherWho: string
  sameName: boolean
  sameId: boolean
  message: string
}

// Peringatan duplikat di dalam satu formulir (tamu utama vs rombongan / antar-rombongan).
export function findGuestDuplicateDetails(
  main: { name: string; idType: IdType; idNo: string },
  companions: Array<{ name: string; idType?: IdType; idNo: string }>
): GuestDuplicateDetail[] {
  const entries = [
    { who: 'Tamu Utama', name: normalizeGuestName(main.name), id: normalizeGuestId(main.idType, main.idNo) },
    ...companions.map((c, i) => ({
      who: `Anggota Rombongan #${i + 2}`,
      name: normalizeGuestName(c.name),
      id: normalizeGuestId(c.idType, c.idNo),
    })),
  ]
  const details: GuestDuplicateDetail[] = []
  for (let i = 1; i < entries.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = entries[j]
      const b = entries[i]
      const sameName = Boolean(a.name && b.name && a.name === b.name)
      const sameId = Boolean(a.id && b.id && a.id === b.id)
      if (!sameName && !sameId) continue
      const message =
        sameName && sameId
          ? `Nama dan nomor identitas ${b.who} sama dengan ${a.who}.`
          : sameId
          ? `Nomor identitas ${b.who} sama dengan ${a.who}.`
          : `Nama ${b.who} sama dengan ${a.who}.`
      details.push({ entryIndex: i, who: b.who, otherWho: a.who, sameName, sameId, message })
    }
  }
  return details
}

export function findGuestDuplicates(
  main: { name: string; idType: IdType; idNo: string },
  companions: Array<{ name: string; idType?: IdType; idNo: string }>
): string[] {
  return findGuestDuplicateDetails(main, companions).map((d) => d.message)
}

export function GuestDuplicateAlert({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null
  return (
    <div role="alert" className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-200">
      <p className="font-semibold">Peringatan data duplikat</p>
      {warnings.map((warning) => (
        <p key={warning}>- {warning}</p>
      ))}
    </div>
  )
}

export function ClearFieldButton({ onClear, label }: { onClear: () => void; label: string }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClear}
      aria-label={label}
      title={label}
      className="absolute right-2.5 top-1/2 hidden size-5 -translate-y-1/2 place-items-center rounded-full bg-gray-500 text-white transition hover:bg-gray-600 group-hover:grid group-focus-within:grid"
    >
      <X className="size-3.5" />
    </button>
  )
}

export function DuplicateIdPopup({ warnings, onClose }: { warnings: string[]; onClose: () => void }) {
  if (warnings.length === 0) return null
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div role="alertdialog" aria-modal="true" aria-labelledby="duplicate-id-title" className="w-full max-w-sm overflow-hidden rounded-2xl border border-destructive/30 bg-card shadow-2xl">
        <div className="flex items-center gap-2 bg-destructive px-5 py-4 text-destructive-foreground">
          <h2 id="duplicate-id-title" className="text-sm font-bold">Nomor unik duplikat</h2>
        </div>
        <div className="space-y-2 p-5">
          <p className="text-xs text-muted-foreground">Nomor unik / nomor identitas yang sama terdeteksi lebih dari 1x:</p>
          <div className="space-y-1 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-[11px] text-destructive">
            {warnings.map((warning) => (
              <p key={warning}>- {warning}</p>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="mt-2 w-full rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            Oke
          </button>
        </div>
      </div>
    </div>
  )
}

export const toCompanionInputs = (r?: Registration | null): CompanionInput[] =>
  (r?.companions ?? []).map((c) => ({
    name: c.name,
    idNo: extractIdNumber(c.id_no),
    idType: detectIdType(c.id_no),
  }))

export function historyToCompanionInputs(
  list: Array<{ name: string; id_no: string }>
): Array<{ name: string; idNo: string; idType: IdType; barcode: string }> {
  return list.map((c) => {
    const raw = (c.id_no ?? '').trim()
    const missing = raw === '' || raw === '-'
    return {
      name: c.name,
      idNo: missing ? '' : extractIdNumber(raw),
      idType: detectIdType(missing ? '' : raw),
      barcode: '',
    }
  })
}

export function CompanyHistoryAlert({
  company,
  onUseGroup,
  onUseGuest,
  onDismiss,
}: {
  company: CompanyHistory
  onUseGroup: (group: CompanyHistoryGroup) => void
  onUseGuest: () => void
  onDismiss: () => void
}) {
  const lastGuest = company.lastGuest?.full_name ?? company.mainGuest?.full_name
  const groups = company.groups ?? []
  return (
    <div role="alert" className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
      <p className="text-xs font-semibold text-foreground">
        {groups.length > 0 ? `Histori rombongan ${company.name}` : `Histori kunjungan ${company.name}`}
      </p>
      <p className="text-[11px] text-muted-foreground">
        Pernah datang {company.visits}x.
        {lastGuest ? ` Tamu utama terakhir: ${lastGuest}.` : ''}
      </p>
      {groups.length > 0 && (
        <div className="space-y-1">
          {groups.map((group, index) => {
            const date = group.registeredAt
              ? new Date(group.registeredAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
              : ''
            return (
              <button
                key={group.key}
                type="button"
                onClick={() => onUseGroup(group)}
                className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-[11px] font-semibold text-foreground transition hover:bg-secondary"
              >
                {index === 0 ? 'Rombongan terbaru' : 'Rombongan sebelumnya'}
                {date ? ` · ${date}` : ''}: {group.mainGuest?.full_name ?? '-'} +{group.companions.length} orang
              </button>
            )
          })}
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onUseGuest}
          className="flex-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground transition hover:bg-primary/90"
        >
          Gunakan Tamu Sebelumnya
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-foreground transition hover:bg-secondary"
        >
          Input Baru
        </button>
      </div>
    </div>
  )
}

export function CompanionsField({ value, onChange }: { value: CompanionInput[]; onChange: (next: CompanionInput[]) => void }) {
  const patch = (index: number, change: Partial<CompanionInput>) => onChange(value.map((c, i) => (i === index ? { ...c, ...change } : c)))
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>
          Orang Tambahan ({value.length} orang · rombongan, KTP masing-masing)
        </span>
        <button type="button" onClick={() => onChange([...value, { name: '', idNo: '' }])} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-semibold text-foreground transition hover:bg-secondary">
          <UserPlus className="size-3" />Tambah Orang
        </button>
      </div>
      {value.length > 0 && (
        <div className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
          {value.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input value={c.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder={`Nama #${i + 1}`} aria-label={`Nama orang tambahan ${i + 1}`} className={inputClass} />
              <input value={c.idNo} onChange={(e) => patch(i, { idNo: e.target.value })} placeholder="Nomor KTP" aria-label={`Nomor KTP orang tambahan ${i + 1}`} className={inputClass} />
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Hapus orang tambahan ${i + 1}`} className="grid size-10 flex-shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive">
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {value.length > 3 && (
        <button type="button" onClick={() => onChange([...value, { name: '', idNo: '' }])} className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-1.5 text-xs font-semibold text-foreground transition hover:bg-secondary">
          <UserPlus className="size-3.5" />Tambah Orang Lagi
        </button>
      )}
    </div>
  )
}

// [today, tomorrow] as YYYY-MM-DD in Jakarta time.
function jakartaDays(): [string, string] {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })
  return [day(0), day(1)]
}

export function ScheduledGuestsBanner({ registrations }: { registrations: Registration[] }) {
  const scheduled = useMemo(() => {
    const [today, tomorrow] = jakartaDays()
    const open = registrations.filter((r) => r.stage !== 'closed' && r.visit_date)
    return { today: open.filter((r) => r.visit_date === today), tomorrow: open.filter((r) => r.visit_date === tomorrow) }
  }, [registrations])
  if (scheduled.today.length === 0 && scheduled.tomorrow.length === 0) return null

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2">
      {([['Tamu terjadwal hari ini', scheduled.today], ['Tamu terjadwal besok (H-1)', scheduled.tomorrow]] as const).map(([title, list]) => (
        <div key={title} className="rounded-xl border border-[#f0d58a] bg-[#fff8e6] px-4 py-3">
          <p className="text-xs font-bold text-[#8a6100]">{title}: {list.length}</p>
          <ul className="mt-1 space-y-0.5 text-xs text-foreground">
            {list.slice(0, 6).map((r) => <li key={r.id}>{r.full_name} <span className="text-muted-foreground">· {r.company_remark} · PIC {r.pic_jai}</span></li>)}
            {list.length > 6 && <li className="text-muted-foreground">+{list.length - 6} lainnya</li>}
          </ul>
        </div>
      ))}
    </div>
  )
}

export const formatVisitDate = (value: string) => value.split('-').reverse().join('/')

export const formatVisitDateLong = (value: string) => {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  const monthLabel = MONTH_LABELS[Number(month) - 1]
  return monthLabel ? `${Number(day)} ${monthLabel} ${year}` : value
}

const WEEKDAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

const parseVisitDateValue = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

const toVisitDateValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function VisitDateField({
  value,
  onChange,
  ariaLabel = 'Tanggal kunjungan',
}: {
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const base = parseVisitDateValue(value) ?? new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const selectedDate = parseVisitDateValue(value)
  const today = new Date()
  const todayValue = toVisitDateValue(today)
  const selectedValue = selectedDate ? toVisitDateValue(selectedDate) : ''

  const days = useMemo(() => {
    const year = viewMonth.getFullYear()
    const month = viewMonth.getMonth()
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7
    const start = new Date(year, month, 1 - firstWeekday)
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
      return { date, value: toVisitDateValue(date), inMonth: date.getMonth() === month }
    })
  }, [viewMonth])

  const openCalendar = () => {
    const base = selectedDate ?? new Date()
    setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1))
    setPosition(null)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (popupRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const trigger = triggerRef.current
      const popup = popupRef.current
      if (!trigger || !popup) return
      const rect = trigger.getBoundingClientRect()
      const gap = 8
      const width = popup.offsetWidth
      const height = popup.offsetHeight
      const left = Math.min(Math.max(gap, rect.left), Math.max(gap, window.innerWidth - width - gap))
      const below = rect.bottom + gap
      const top = below + height > window.innerHeight - gap && rect.top - height - gap >= gap
        ? rect.top - height - gap
        : below
      setPosition({ top, left })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, viewMonth])

  const pickDate = (nextValue: string) => {
    onChange(nextValue)
    setOpen(false)
  }

  const shiftMonth = (delta: number) => {
    setViewMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1))
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openCalendar())}
        className={`flex h-10 w-full items-center justify-between gap-3 rounded-xl border border-input bg-card px-3.5 text-left text-sm text-foreground outline-none transition hover:border-primary/50 focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/15 ${open ? 'border-ring ring-4 ring-ring/15' : ''}`}
      >
        <span className={`tabular-nums ${value ? '' : 'text-muted-foreground'}`}>
          {value ? formatVisitDateLong(value) : 'Pilih tanggal kunjungan'}
        </span>
        <span className={`grid size-7 shrink-0 place-items-center rounded-lg transition ${open ? 'bg-primary text-primary-foreground' : 'bg-secondary/60 text-muted-foreground'}`}>
          <CalendarDays className="size-4" />
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popupRef}
          role="dialog"
          aria-label={ariaLabel}
          style={{ top: position?.top ?? -9999, left: position?.left ?? -9999 }}
          className="fixed z-[90] w-[18rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl shadow-black/15"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/30 px-3 py-2.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="grid size-8 place-items-center rounded-lg border border-border bg-card text-foreground transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <ChevronLeft className="size-4" />
            </button>
            <div className="text-center">
              <p className="font-display text-sm font-bold leading-none text-foreground">
                {MONTH_LABELS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
              </p>
              <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Pilih tanggal</p>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Bulan berikutnya"
              className="grid size-8 place-items-center rounded-lg border border-border bg-card text-foreground transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="p-3">
            <div className="mb-1.5 grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((label) => (
                <span key={label} className="grid h-7 place-items-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {label}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {days.map(({ date, value: dayValue, inMonth }) => {
                const isSelected = dayValue === selectedValue
                const isToday = dayValue === todayValue
                return (
                  <button
                    key={dayValue}
                    type="button"
                    onClick={() => pickDate(dayValue)}
                    aria-label={formatVisitDateLong(dayValue)}
                    aria-pressed={isSelected}
                    aria-current={isToday ? 'date' : undefined}
                    className={`grid h-9 place-items-center rounded-xl text-xs font-medium tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25'
                        : isToday
                          ? 'border border-primary/40 bg-primary/10 font-bold text-primary hover:bg-primary/15'
                          : inMonth
                            ? 'text-foreground hover:bg-secondary'
                            : 'text-muted-foreground/45 hover:bg-secondary/60'
                    }`}
                  >
                    {date.getDate()}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border bg-secondary/20 px-3 py-2.5">
            <span className="truncate text-[11px] font-medium text-muted-foreground tabular-nums">
              {value ? formatVisitDateLong(value) : 'Belum dipilih'}
            </span>
            <button
              type="button"
              onClick={() => pickDate(todayValue)}
              className="shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              Hari ini
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

export function idStatusText(r: Registration): string {
  if (!r.id_verified_at) return 'Belum diverifikasi'
  if (r.id_returned_at) return 'Dikembalikan'
  return r.stage === 'closed' ? 'Belum dikembalikan' : 'Diverifikasi'
}

// Closed visit with a verified KTP that never went back: red flag.
export function IdStatusBadge({ r }: { r: Registration }) {
  if (!r.id_verified_at) return null
  if (r.id_returned_at) return <span className="mt-1 block text-[10px] text-muted-foreground">KTP sudah dikembalikan</span>
  if (r.stage === 'closed') return <span className="mt-1 block rounded bg-destructive/10 px-1.5 py-0.5 text-[10px] font-bold text-destructive">KTP belum dikembalikan</span>
  return <span className="mt-1 block text-[10px] font-semibold text-[#1a5fa0]">KTP diverifikasi</span>
}
