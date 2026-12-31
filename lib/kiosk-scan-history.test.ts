import { describe, expect, it } from 'vitest'
import {
  SECURITY_REGISTRATION_CONTEXTS,
  buildRegistrationScanEntry,
  formatJakartaClockParts,
  formatReturnCardSince,
  mergeRegistrationHistory,
  resolveCardInfo,
  upsertScanHistory,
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

describe('Poin #8 — Riwayat scan kartu & detail perusahaan saat scan in/out', () => {
  it('includes companyName, guestName, cardLabel, entryAt, and null exitAt on scan in', () => {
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

  it('moves the newest scan-in / scan-out activity to the top without duplicating the visit', () => {
    const guestAIn = buildRegistrationScanEntry({
      id: 1,
      full_name: 'Andi',
      company_remark: 'PT Alpha',
      current_card_type: 'visitor',
      visitor_card_barcode: 'L2001',
      entry_at: '2026-12-31T01:00:00.000Z',
      exit_at: null,
    }, 'in')

    const guestBIn = buildRegistrationScanEntry({
      id: 2,
      full_name: 'Budi',
      company_remark: 'PT Beta',
      current_card_type: 'vendor',
      vendor_card_barcode: 'L1002',
      entry_at: '2026-12-31T02:00:00.000Z',
      exit_at: null,
    }, 'in')

    let list = upsertScanHistory([], guestAIn)
    list = upsertScanHistory(list, guestBIn)
    expect(list.map((x) => x.guestName)).toEqual(['Budi', 'Andi'])

    // Guest A scans out later -> updates exitAt and rises to row #0
    const guestAOut = buildRegistrationScanEntry({
      id: 1,
      full_name: 'Andi',
      company_remark: 'PT Alpha',
      current_card_type: null,
      visitor_card_barcode: 'L2001',
      entry_at: '2026-12-31T01:00:00.000Z',
      exit_at: '2026-12-31T03:30:00.000Z',
    }, 'out')

    list = upsertScanHistory(list, guestAOut)
    expect(list).toHaveLength(2)
    expect(list[0].guestName).toBe('Andi')
    expect(list[0].companyName).toBe('PT Alpha')
    expect(list[0].cardLabel).toBe('Visitor · L2001')
    expect(list[0].exitAt).toBe('2026-12-31T03:30:00.000Z')
    expect(list[1].guestName).toBe('Budi')
    expect(list[1].exitAt).toBeNull()
  })

  it('merges DB scan history rows while preserving non-registration live returns newest-first', () => {
    const specialReturn = {
      id: 'sa-10-SA-01',
      companyName: 'PT Server Care',
      guestName: 'Deni',
      cardLabel: 'Special Area · SA-01',
      cardType: 'special_area',
      cardNumber: 'SA-01',
      entryAt: '2026-12-31T01:00:00.000Z',
      exitAt: '2026-12-31T04:00:00.000Z',
      direction: 'out' as const,
      activityAt: '2026-12-31T04:00:00.000Z',
    }

    const merged = mergeRegistrationHistory([specialReturn], [
      {
        id: 20,
        full_name: 'Eka',
        company_remark: 'PT Gamma',
        current_card_type: 'supplier',
        supplier_card_barcode: 'SUP-01',
        entry_at: '2026-12-31T02:00:00.000Z',
        exit_at: null,
      },
    ])

    expect(merged.map((m) => m.id)).toEqual(['sa-10-SA-01', 'reg-20'])
  })
})

