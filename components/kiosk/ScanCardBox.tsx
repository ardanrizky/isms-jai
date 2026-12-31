// components/kiosk/ScanCardBox.tsx
'use client'

// "Scan Kartu" at the top of Security: scan a card and the
// right thing happens for the guest it belongs to — no looking the name up in
// the list (see app/api/vendor-registrations/scan). The field keeps the
// cursor, so cards can be scanned one after another.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, History, Loader2, ScanLine, X } from 'lucide-react'
import { API_BASE_PATH } from '@/lib/config'
import { SECURITY_CARD_LABEL, cardsChanged, formatTimeParts, inputClass, isRepeatScan, markScanned, type Registration } from '@/components/kiosk/kiosk-shared'
import { buildRegistrationScanEntry, formatJakartaClockParts, type ScanHistoryEntry } from '@/lib/kiosk-scan-history'

type ScanResult = 'out' | 'returned' | 'swap' | 'in' | 'choose' | 'unknown' | 'blocked'
// offerKind: the kind of Lobby card the scanned number is (lib/card-ranges.ts) — only that registration is offered; null = none fits.
type Outcome = {
  tone: 'in' | 'out' | 'warn'
  message: string
  at?: string | null
  barcode: string
  record?: ScanHistoryEntry
  candidates?: Registration[]
  pickFor?: 'approve' | 'scan'
  offerRegister?: boolean
  offerKind?: string | null
  note?: string
}

function ClockCell({ value }: { value: string | null }) {
  const parts = formatJakartaClockParts(value)
  if (!parts) return <span className="text-xs text-muted-foreground">-</span>
  return (
    <div className="leading-tight">
      <span className="block text-xs font-semibold tabular-nums text-foreground">{parts.time}</span>
      <span className="block text-[10px] text-muted-foreground">{parts.date}</span>
    </div>
  )
}

export function ScanCardBox({
  station,
  onChanged,
  onSwap,
  registerOptions,
  focusKey = 0,
  scanHistory = [],
  onScanRecord,
}: {
  station: 'lobby' | 'security'
  /** A guest's state changed — reload the list. */
  onChanged: () => void
  /** Lobby: a guest arrived with a Security card — open them to scan the Lobby card. */
  onSwap?: (registration: Registration) => void
  /** Lobby: buttons offered for a card nobody holds ("Daftarkan Visitor" …). */
  registerOptions?: { label: string; kind?: string; onPick: (barcode: string) => void }[]
  /** Changes when the cursor should come back to the scan field (e.g. after a card swap in the detail panel). */
  focusKey?: number
  /** Compact live history of card check-ins and check-outs (newest first). */
  scanHistory?: ScanHistoryEntry[]
  /** Called whenever a scan-in or scan-out updates a scan history record. */
  onScanRecord?: (entry: ScanHistoryEntry) => void
}) {
  const [barcode, setBarcode] = useState('')
  const [busy, setBusy] = useState(false)
  // Set at once (the state above only on the next render): a second read that
  // arrives while a scan is still on its way is dropped, not glued onto it.
  const busyRef = useRef(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const refocus = () => window.setTimeout(() => inputRef.current?.focus(), 0)
  useEffect(() => { inputRef.current?.focus() }, [focusKey])

  const scan = async (code: string, id?: number) => {
    busyRef.current = true
    setBusy(true)
    setBarcode('')
    // After a 'swap' the cursor belongs to the detail panel (next scan: the Lobby card).
    let keepFocus = true
    try {
      const res = await fetch(`${API_BASE_PATH}/api/vendor-registrations/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ barcode: code, station, ...(id ? { id } : {}) }),
      })
      const data = await res.json().catch(() => null) as {
        result?: ScanResult
        message?: string
        registration?: Registration
        scanRecord?: ScanHistoryEntry
        candidates?: Registration[]
        cardKind?: string | null
        permit?: { returned_at?: string | null }
      } | null
      const message = data?.message ?? 'Gagal memproses scan kartu.'
      const resolvedRecord = data?.scanRecord ?? (data?.registration && (data.result === 'out' || data.result === 'returned')
        ? buildRegistrationScanEntry(data.registration, data.result === 'returned' ? 'returned' : 'out', { cardNumber: code })
        : undefined)
      switch (data?.result) {
        case 'out':
          markScanned(code)
          if (resolvedRecord) onScanRecord?.(resolvedRecord)
          setOutcome({ tone: 'out', message, at: data.registration?.exit_at ?? data.permit?.returned_at, barcode: code, record: resolvedRecord })
          onChanged()
          cardsChanged()
          break
        case 'returned':
          markScanned(code)
          if (resolvedRecord) onScanRecord?.(resolvedRecord)
          setOutcome({ tone: 'out', message, at: new Date().toISOString(), barcode: code, record: resolvedRecord })
          onChanged()
          break
        case 'swap':
          markScanned(code)
          setOutcome({ tone: 'in', message, barcode: code })
          if (data.registration && onSwap) { onSwap(data.registration); keepFocus = false }
          break
        case 'in':
          setOutcome({ tone: 'in', message, barcode: code, candidates: data.candidates ?? [], pickFor: 'approve' })
          break
        case 'choose':
          setOutcome({ tone: 'warn', message, barcode: code, candidates: data.candidates ?? [], pickFor: 'scan' })
          break
        case 'unknown':
          setOutcome({ tone: 'warn', message, barcode: code, offerRegister: true, offerKind: data.cardKind })
          break
        default:
          setOutcome({ tone: 'warn', message, barcode: code })
      }
    } catch {
      setOutcome({ tone: 'warn', message: 'Tidak dapat menghubungi server.', barcode: code })
    } finally {
      busyRef.current = false
      setBusy(false)
      setBarcode('')
      if (keepFocus) refocus()
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (busyRef.current) return
    const code = barcode.trim()
    // Pressed with nothing in the field: say what is expected and put the cursor there.
    if (!code) {
      setOutcome({ tone: 'warn', message: 'Belum ada nomor kartu. Scan kartunya, atau ketik nomornya di kolom ini lalu tekan Enter / Scan.', barcode: '' })
      refocus()
      return
    }
    // The card just handled, read a second time: the result shown stays.
    if (isRepeatScan(code)) {
      setBarcode('')
      setOutcome((shown) => shown
        ? { ...shown, note: `${shown.barcode || code} ter-scan 2× — scan kedua diabaikan. Memang perlu di-scan lagi? Tunggu beberapa detik.` }
        : { tone: 'warn', message: `${code} baru saja di-scan — scan kedua diabaikan.`, barcode: code })
      refocus()
      return
    }
    scan(code)
  }

  // Scan in at Security: hand the scanned card to the chosen guest.
  const approve = async (guest: Registration, code: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/vendor-registrations/${guest.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'approve', barcode: code }),
      })
      const data = await res.json().catch(() => null) as { registration?: Registration; scanRecord?: ScanHistoryEntry; message?: string } | null
      if (!res.ok) { setOutcome({ tone: 'warn', message: data?.message ?? 'Gagal memproses.', barcode: code }); return }
      markScanned(code)
      const record = data?.scanRecord ?? (data?.registration
        ? buildRegistrationScanEntry(data.registration, 'in', { cardType: guest.security_card_type, cardNumber: code })
        : buildRegistrationScanEntry({ ...guest, entry_at: new Date().toISOString() }, 'in', { cardType: guest.security_card_type, cardNumber: code }))
      onScanRecord?.(record)
      setOutcome({
        tone: 'in',
        message: `Scan in — ${guest.full_name} (${guest.company_remark}) masuk dengan kartu ${SECURITY_CARD_LABEL[guest.security_card_type]} ${code}.`,
        at: data?.registration?.entry_at ?? record.entryAt,
        barcode: code,
        record,
      })
      onChanged()
    } catch {
      setOutcome({ tone: 'warn', message: 'Tidak dapat menghubungi server.', barcode: code })
    } finally {
      busyRef.current = false
      setBusy(false)
      refocus()
    }
  }

  const tone = outcome?.tone === 'in'
    ? 'border-emerald-300/70 bg-emerald-50 text-emerald-900'
    : outcome?.tone === 'out'
      ? 'border-sky-300/70 bg-sky-50 text-sky-900'
      : 'border-amber-300/70 bg-amber-50 text-amber-900'
  const at = formatTimeParts(outcome?.at ?? null)

  return (
    <section aria-label="Scan kartu" className="mb-6 space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="portal-eyebrow">Scan Kartu — Masuk / Keluar</p>
          <p className="text-[11px] text-muted-foreground">
            {station === 'security'
              ? 'Kartu yang sedang dipakai → tamu keluar. Kartu baru → pilih tamu yang menunggu.'
              : 'Kartu Lobby yang sedang dipakai → dikembalikan. Kartu Security → tukar kartu.'}
          </p>
        </div>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input ref={inputRef} value={barcode} onChange={(e) => { if (!busyRef.current) setBarcode(e.target.value) }} aria-label="Scan kartu tamu" placeholder="Scan atau ketik nomor kartu, lalu Enter..." autoComplete="off" className={`${inputClass} h-12 pl-10 text-base`} />
          </div>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}Scan
          </button>
        </form>

        {outcome && (
          <div role="status" data-testid="scan-result" data-tone={outcome.tone} className={`mt-3 rounded-xl border px-4 py-3 ${tone}`}>
            <div className="flex items-start gap-3">
              {outcome.tone === 'in' ? <ArrowDownToLine className="mt-0.5 size-5 flex-shrink-0" /> : outcome.tone === 'out' ? <ArrowUpFromLine className="mt-0.5 size-5 flex-shrink-0" /> : <ScanLine className="mt-0.5 size-5 flex-shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{outcome.message}</p>
                {outcome.record ? (
                  <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] opacity-90" data-testid="scan-record-details">
                    <div><dt className="inline font-semibold">Nama Perusahaan: </dt><dd className="inline">{outcome.record.companyName}</dd></div>
                    <div><dt className="inline font-semibold">Nama Orang: </dt><dd className="inline">{outcome.record.guestName}</dd></div>
                    <div><dt className="inline font-semibold">Nama Kartu: </dt><dd className="inline font-mono">{outcome.record.cardLabel}</dd></div>
                    {outcome.record.direction === 'in' ? (
                      <div><dt className="inline font-semibold">Jam Masuk: </dt><dd className="inline tabular-nums">{formatJakartaClockParts(outcome.record.entryAt)?.time ?? '-'}</dd></div>
                    ) : (
                      <>
                        <div><dt className="inline font-semibold">Jam Masuk: </dt><dd className="inline tabular-nums">{formatJakartaClockParts(outcome.record.entryAt)?.time ?? '-'}</dd></div>
                        <div><dt className="inline font-semibold">Jam Keluar: </dt><dd className="inline tabular-nums">{formatJakartaClockParts(outcome.record.exitAt)?.time ?? '-'}</dd></div>
                      </>
                    )}
                  </dl>
                ) : (
                  outcome.barcode && <p className="mt-0.5 font-mono text-[11px] opacity-80">{outcome.barcode}{at ? ` · ${at.time}` : ''}</p>
                )}
                {outcome.note && <p data-testid="scan-note" className="mt-1 text-[11px] font-medium opacity-80">{outcome.note}</p>}
              </div>
              <button type="button" onClick={() => { setOutcome(null); refocus() }} aria-label="Tutup hasil scan" className="grid size-7 flex-shrink-0 place-items-center rounded-full opacity-70 transition hover:bg-black/5 hover:opacity-100">
                <X className="size-4" />
              </button>
            </div>

            {outcome.candidates && outcome.candidates.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5">
                {outcome.candidates.map((guest) => (
                  <li key={guest.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (outcome.pickFor === 'approve' ? approve(guest, outcome.barcode) : scan(outcome.barcode, guest.id))}
                      className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-black/10 bg-white/70 px-3 py-2 text-left text-sm text-foreground transition hover:bg-white disabled:opacity-60"
                    >
                      <span className="min-w-0">
                        <span className="font-semibold">{guest.full_name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{[guest.company_remark, guest.pic_jai && guest.pic_jai !== '-' ? `PIC ${guest.pic_jai}` : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-bold text-secondary-foreground">
                        {guest.entry_path === 'security' ? SECURITY_CARD_LABEL[guest.security_card_type] : 'Security'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {outcome.offerRegister && registerOptions && registerOptions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {registerOptions.filter((option) => outcome.offerKind === undefined || !option.kind || option.kind === outcome.offerKind).map((option) => (
                  <button key={option.label} type="button" onClick={() => { option.onPick(outcome.barcode); setOutcome(null) }} className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground shadow-sm transition-transform hover:-translate-y-0.5">
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact live table of card scan ins and outs so Security doesn't need to scroll down */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" data-testid="scan-history-table">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-5 py-3">
          <div className="flex items-center gap-2">
            <History className="size-4 text-muted-foreground" />
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Riwayat Scan Kartu</p>
          </div>
          <span className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground border border-border">
            {scanHistory.length} aktivitas terbaru
          </span>
        </div>
        <div className="max-h-64 overflow-x-auto overflow-y-auto">
          <table className="w-full table-auto text-sm">
            <thead className="sticky top-0 z-10 bg-secondary/75 backdrop-blur-xs">
              <tr>
                {['Nama Perusahaan', 'Nama Orang', 'Nama Kartu', 'Jam Masuk'].map((head) => (
                  <th key={head} className="whitespace-nowrap px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {scanHistory.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-xs text-muted-foreground">
                    Belum ada riwayat scan kartu.
                  </td>
                </tr>
              ) : (
                scanHistory.map((entry, idx) => (
                  <tr key={entry.id} className={idx % 2 ? 'bg-secondary/20' : ''}>
                    <td className="px-4 py-2.5 text-xs font-medium text-foreground break-words">{entry.companyName}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-foreground break-words">
                      <span>{entry.guestName}</span>
                      {(entry.companionCount ?? 0) > 0 && (
                        <span className="ml-1.5 inline-block rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          +{entry.companionCount} orang
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                        <ScanLine className="size-3" />
                        {entry.cardLabel}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5"><ClockCell value={entry.entryAt} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
