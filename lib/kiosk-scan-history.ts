// lib/kiosk-scan-history.ts
// Shared types and pure helpers for Security card scan notifications,
// ReturnCardDialog time formatting, and the compact Scan History table.

export type SecurityRegistrationContext = 'all' | 'closed'

export const SECURITY_REGISTRATION_CONTEXTS: Array<{ value: SecurityRegistrationContext; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'closed', label: 'Kunjungan selesai' },
]

export type ScanDirection = 'in' | 'out' | 'returned'

export type ScanHistoryEntry = {
  id: string
  registrationId?: number
  companyName: string
  guestName: string
  companionCount?: number
  cardLabel: string
  cardType: string | null
  cardNumber: string
  entryAt: string | null
  exitAt: string | null
  direction: ScanDirection
  activityAt: string
}

export type RegistrationScanSource = {
  id: number
  full_name: string
  company_remark: string
  entry_path?: string | null
  stage?: string | null
  current_card_type?: string | null
  security_card_type?: string | null
  security_card_barcode?: string | null
  visitor_card_barcode?: string | null
  vendor_card_barcode?: string | null
  supplier_card_barcode?: string | null
  affiliate_card_barcode?: string | null
  special_area_card_barcode?: string | null
  photography_card_barcode?: string | null
  at_work_area?: boolean
  entry_at: string | null
  exit_at: string | null
  companions?: unknown[] | null
}

const CARD_DISPLAY_LABEL: Record<string, string> = {
  visitor: 'Visitor',
  vendor: 'Vendor',
  supplier: 'Supplier',
  affiliate: 'Affiliate',
  special_area: 'Special Area',
  photography: 'Photography',
}

const CARD_FIELDS: Array<{ type: string; field: keyof RegistrationScanSource }> = [
  { type: 'visitor', field: 'visitor_card_barcode' },
  { type: 'vendor', field: 'vendor_card_barcode' },
  { type: 'supplier', field: 'supplier_card_barcode' },
  { type: 'affiliate', field: 'affiliate_card_barcode' },
  { type: 'special_area', field: 'special_area_card_barcode' },
  { type: 'photography', field: 'photography_card_barcode' },
]

export function formatCardDisplayName(cardType: string | null | undefined, cardNumber: string | null | undefined): string {
  const typeLabel = cardType && CARD_DISPLAY_LABEL[cardType] ? CARD_DISPLAY_LABEL[cardType] : 'Kartu'
  const num = (cardNumber ?? '').trim()
  return num ? `${typeLabel} · ${num}` : typeLabel
}

/** Formats an ISO timestamp into Asia/Jakarta clock time (`HH:mm`) and short date. */
export function formatJakartaClockParts(value: string | null | undefined): { time: string; date: string } | null {
  if (!value) return null
  const at = new Date(value)
  if (Number.isNaN(at.getTime())) return null
  const timeParts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Jakarta',
  }).formatToParts(at)
  const hour = timeParts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = timeParts.find((p) => p.type === 'minute')?.value ?? '00'
  const date = at.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  })
  return { time: `${hour}:${minute}`, date }
}

/** Formats card issue date + entry clock time for ReturnCardDialog (`13-OKT 2026 · 08:30`). */
export function formatReturnCardSince(value: string | null | undefined): string {
  if (!value) return '—'
  const at = new Date(value)
  if (Number.isNaN(at.getTime())) return '—'
  const parts = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).formatToParts(at)
  const day = parts.find((p) => p.type === 'day')?.value ?? ''
  const month = (parts.find((p) => p.type === 'month')?.value ?? '').replace('.', '').toUpperCase()
  const year = parts.find((p) => p.type === 'year')?.value ?? ''
  const clock = formatJakartaClockParts(value)?.time ?? ''
  const datePart = day && month && year ? `${day}-${month} ${year}` : value
  return clock ? `${datePart} · ${clock}` : datePart
}

export function resolveCardInfo(row: RegistrationScanSource): { cardType: string | null; cardNumber: string; cardLabel: string } {
  if (row.current_card_type) {
    const match = CARD_FIELDS.find((c) => c.type === row.current_card_type)
    const raw = match ? (row[match.field] as string | null | undefined) : null
    const num = (raw || row.security_card_barcode || '').trim()
    return { cardType: row.current_card_type, cardNumber: num, cardLabel: formatCardDisplayName(row.current_card_type, num) }
  }
  if (row.entry_path === 'security' && row.security_card_barcode) {
    const type = row.security_card_type || 'visitor'
    const num = row.security_card_barcode.trim()
    return { cardType: type, cardNumber: num, cardLabel: formatCardDisplayName(type, num) }
  }
  for (const { type, field } of CARD_FIELDS) {
    const raw = row[field] as string | null | undefined
    if (raw && raw.trim()) {
      const num = raw.trim()
      return { cardType: type, cardNumber: num, cardLabel: formatCardDisplayName(type, num) }
    }
  }
  return { cardType: null, cardNumber: '', cardLabel: '—' }
}

/** Builds a ScanHistoryEntry from a vendor_registrations row. */
export function buildRegistrationScanEntry(
  row: RegistrationScanSource,
  direction?: ScanDirection,
  override?: { cardType?: string | null; cardNumber?: string; scannedAt?: string }
): ScanHistoryEntry {
  const resolved = resolveCardInfo(row)
  const cardType = override?.cardType !== undefined ? override.cardType : resolved.cardType
  const cardNumber = override?.cardNumber !== undefined ? override.cardNumber : resolved.cardNumber
  const cardLabel = formatCardDisplayName(cardType, cardNumber)
  const inferredDirection: ScanDirection = direction ?? (row.exit_at ? 'out' : 'in')
  const activityAt = override?.scannedAt ?? row.exit_at ?? row.entry_at ?? new Date().toISOString()

  return {
    id: `reg-${row.id}`,
    registrationId: row.id,
    companyName: (row.company_remark || '').trim() || '-',
    guestName: (row.full_name || '').trim() || '-',
    companionCount: Array.isArray(row.companions) ? row.companions.length : 0,
    cardLabel,
    cardType,
    cardNumber,
    entryAt: row.entry_at,
    exitAt: row.exit_at,
    direction: inferredDirection,
    activityAt,
  }
}

function entrySortMs(entry: ScanHistoryEntry): number {
  const ts = Date.parse(entry.activityAt || entry.exitAt || entry.entryAt || '')
  return Number.isNaN(ts) ? 0 : ts
}

/** Inserts or updates a scan event and keeps the list ordered newest-first. */
export function upsertScanHistory(
  list: ScanHistoryEntry[],
  incoming: ScanHistoryEntry,
  limit = 30
): ScanHistoryEntry[] {
  const existingIndex = list.findIndex(
    (item) =>
      item.id === incoming.id ||
      (incoming.registrationId != null &&
        item.registrationId === incoming.registrationId &&
        item.id.startsWith('reg-') &&
        incoming.id.startsWith('reg-'))
  )

  let mergedEntry = incoming
  if (existingIndex >= 0) {
    const prev = list[existingIndex]
    mergedEntry = {
      ...prev,
      ...incoming,
      companyName: incoming.companyName && incoming.companyName !== '-' ? incoming.companyName : prev.companyName,
      guestName: incoming.guestName && incoming.guestName !== '-' ? incoming.guestName : prev.guestName,
      cardLabel: incoming.cardLabel && incoming.cardLabel !== '—' ? incoming.cardLabel : prev.cardLabel,
      cardNumber: incoming.cardNumber || prev.cardNumber,
      cardType: incoming.cardType ?? prev.cardType,
      entryAt: incoming.entryAt ?? prev.entryAt,
      exitAt: incoming.exitAt ?? prev.exitAt,
      companionCount: incoming.companionCount ?? prev.companionCount,
    }
  }

  const next = list.filter((_, idx) => idx !== existingIndex)
  next.unshift(mergedEntry)
  next.sort((a, b) => entrySortMs(b) - entrySortMs(a))
  return next.slice(0, limit)
}

/** Merges database scan rows into the live scan history list, keeping newest-first order. */
export function mergeRegistrationHistory(
  current: ScanHistoryEntry[],
  rows: RegistrationScanSource[],
  limit = 30
): ScanHistoryEntry[] {
  let next = [...current]
  for (const row of rows) {
    if (!row.entry_at && !row.exit_at) continue
    next = upsertScanHistory(next, buildRegistrationScanEntry(row), limit)
  }
  return next
}
