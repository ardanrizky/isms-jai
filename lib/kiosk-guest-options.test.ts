import { describe, expect, it } from 'vitest'
import {
  OTHERS_OPTION_VALUE,
  buildEditablePicOptions,
  isValidOptionCategory,
  normalizeKioskOptionLabel,
  resolveDropdownOrOtherState,
  resolveFinalDropdownValue,
  resolveMasterOnlySelection,
  type KioskGuestOption,
} from '@/lib/kiosk-guest-options'
import { canManageKioskOptions, canReadKioskOptions } from '@/app/api/kiosk-options/route'

const SAMPLE_PICS: KioskGuestOption[] = [
  { id: 1, category: 'pic', label: 'Pak Budi (IT)', created_at: '', updated_at: '' },
  { id: 2, category: 'pic', label: 'Bu Sari (PGA)', created_at: '', updated_at: '' },
]

describe('Poin #11 — Validasi & normalisasi master PIC & Tujuan', () => {
  it('validates categories strictly to pic or purpose', () => {
    expect(isValidOptionCategory('pic')).toBe(true)
    expect(isValidOptionCategory('purpose')).toBe(true)
    expect(isValidOptionCategory('other')).toBe(false)
    expect(isValidOptionCategory(null)).toBe(false)
  })

  it('trims, collapses inner spaces, and rejects empty labels', () => {
    expect(normalizeKioskOptionLabel('  Pak   Budi  (IT)  ')).toBe('Pak Budi (IT)')
    expect(normalizeKioskOptionLabel('   ')).toBeNull()
    expect(normalizeKioskOptionLabel(undefined)).toBeNull()
  })

  it('enforces Admin ISMS only for management and Security/Admin ISMS for reading', () => {
    expect(canReadKioskOptions(null)).toBe(false)
    expect(canReadKioskOptions({ sub: 1, username: 'sec', role: 'security' })).toBe(true)
    expect(canReadKioskOptions({ sub: 2, username: 'admin', role: 'ism_admin' })).toBe(true)
    expect(canReadKioskOptions({ sub: 3, username: 'section.pga.ir', role: 'section' })).toBe(false)

    expect(canManageKioskOptions(null)).toBe(false)
    expect(canManageKioskOptions({ sub: 1, username: 'sec', role: 'security' })).toBe(false)
    expect(canManageKioskOptions({ sub: 3, username: 'section.pga.ir', role: 'section' })).toBe(false)
    expect(canManageKioskOptions({ sub: 2, username: 'admin', role: 'ism_admin' })).toBe(true)
  })
})

describe('Poin #10 — PIC master-only & Tujuan dengan Others', () => {
  it('resolves PIC autofill strictly against master options without Others', () => {
    expect(resolveMasterOnlySelection('pak budi (it)', SAMPLE_PICS)).toBe('Pak Budi (IT)')
    expect(resolveMasterOnlySelection('Pak Eko (Tidak Ada)', SAMPLE_PICS)).toBe('')
    expect(resolveMasterOnlySelection('-', SAMPLE_PICS)).toBe('')
    expect(resolveMasterOnlySelection('Pak Budi (IT)', [])).toBe('')
  })

  it('preserves legacy PIC value in edit options without introducing Others', () => {
    const opts = buildEditablePicOptions('Pak Eko (Legacy)', SAMPLE_PICS)
    expect(opts[0]).toEqual({ value: 'Pak Eko (Legacy)', label: 'Pak Eko (Legacy)' })
    expect(opts.some((o) => o.value === OTHERS_OPTION_VALUE)).toBe(false)

    const matchingOpts = buildEditablePicOptions('bu sari (pga)', SAMPLE_PICS)
    expect(matchingOpts).toHaveLength(2)
  })

  it('supports Purpose dropdown + Others and preserves legacy Purpose text', () => {
    expect(resolveDropdownOrOtherState('Audit Eksternal', [])).toEqual({
      selected: OTHERS_OPTION_VALUE,
      custom: 'Audit Eksternal',
    })
    expect(resolveDropdownOrOtherState('Kunjungan Lama', SAMPLE_PICS)).toEqual({
      selected: OTHERS_OPTION_VALUE,
      custom: 'Kunjungan Lama',
    })
    expect(resolveFinalDropdownValue('', 'Audit Eksternal', 0)).toBe('Audit Eksternal')
    expect(resolveFinalDropdownValue(OTHERS_OPTION_VALUE, '  Kunjungan Khusus  ', 2)).toBe('Kunjungan Khusus')
    expect(resolveFinalDropdownValue('Audit Rutin', 'ignored', 2)).toBe('Audit Rutin')
  })
})
