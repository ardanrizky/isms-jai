import { describe, expect, it } from 'vitest'
import {
  SECURITY_REGISTRATION_CONTEXTS,
  buildRegistrationScanEntry,
  formatJakartaClockParts,
  formatReturnCardSince,
  resolveCardInfo,
} from '@/lib/kiosk-scan-history'

describe('Poin #13 — Filter konteks Security tanpa filter Lobby', () => {
  it('only keeps Semua (default) and Kunjungan selesai tabs', () => {
    expect(SECURITY_REGISTRATION_CONTEXTS).toEqual([
      { value: 'all', label: 'Semua' },
      { value: 'closed', label: 'Kunjungan selesai' },
    ])
  })
})

describe('Poin #7 — Format tanggal & jam masuk pada Pengembalian Kartu ID', () => {
  it('renders date and HH:mm entry clock in Asia/Jakarta timezone', () => {
    // 2026-10-13T01:30:00Z = 08:30 WIB (Asia/Jakarta)
    const formatted = formatReturnCardSince('2026-10-13T01:30:00.000Z')
    expect(formatted).toContain('13-OKT 2026')
    expect(formatted).toContain('08:30')

    const parts = formatJakartaClockParts('2026-10-13T01:30:00.000Z')
    expect(parts?.time).toBe('08:30')
    expect(formatReturnCardSince(null)).toBe('—')
  })
})

describe('Poin #8 — Data notifikasi scan masuk/keluar & info perusahaan', () => {
  it('includes companyName, guestName, companionCount, cardLabel, entryAt, and null exitAt on scan in', () => {
    const entry = buildRegistrationScanEntry({
      id: 101,
      full_name: 'Budi Santoso',
      company_remark: 'PT Maju Jaya',
      entry_path: 'lobby_affiliate',
      stage: 'active',
      current_card_type: 'supplier',
      supplier_card_barcode: 'SUP-09',
      entry_at: '2026-12-31T01:15:00.000Z',
      exit_at: null,
      companions: [{ name: 'Ani' }],
    }, 'in')

    expect(entry).toMatchObject({
      id: 'reg-101',
      registrationId: 101,
      companyName: 'PT Maju Jaya',
      guestName: 'Budi Santoso',
      companionCount: 1,
      cardLabel: 'Supplier · SUP-09',
      entryAt: '2026-12-31T01:15:00.000Z',
      exitAt: null,
      direction: 'in',
    })
  })

  it('resolves card label on closed registrations where current_card_type is null', () => {
    const card = resolveCardInfo({
      id: 55,
      full_name: 'Sari',
      company_remark: 'PT Contoh',
      entry_path: 'security',
      stage: 'closed',
      current_card_type: null,
      security_card_type: 'visitor',
      security_card_barcode: 'SEC-12',
      entry_at: '2026-12-31T01:00:00.000Z',
      exit_at: '2026-12-31T03:00:00.000Z',
    })
    expect(card.cardLabel).toBe('Visitor · SEC-12')
  })
})
