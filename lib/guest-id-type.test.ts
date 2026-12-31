import { describe, expect, it } from 'vitest'
import {
  detectIdType,
  extractIdNumber,
  findGuestDuplicates,
  formatIdCardValue,
  validateGuestId,
} from '@/components/kiosk/guest-form-fields'

describe('Lainnya identity type', () => {
  it('accepts free text and empty values without digit limits', () => {
    expect(validateGuestId('lainnya', '')).toBeNull()
    expect(validateGuestId('lainnya', 'No. Karyawan A-12 / Tanpa KTP')).toBeNull()
    expect(validateGuestId('ktp', '123')).not.toBeNull()
  })

  it('formats, detects, and extracts the Lainnya prefix', () => {
    expect(formatIdCardValue('lainnya', 'No. Karyawan A-12')).toBe('Lainnya: No. Karyawan A-12')
    expect(formatIdCardValue('lainnya', '')).toBe('Lainnya')
    expect(detectIdType('Lainnya: No. Karyawan A-12')).toBe('lainnya')
    expect(detectIdType('Lainnya')).toBe('lainnya')
    expect(extractIdNumber('Lainnya: No. Karyawan A-12')).toBe('No. Karyawan A-12')
    expect(extractIdNumber('Lainnya')).toBe('')
  })

  it('does not flag two blank Lainnya IDs as duplicate IDs', () => {
    expect(
      findGuestDuplicates(
        { name: 'Tamu A', idType: 'lainnya', idNo: '' },
        [{ name: 'Tamu B', idType: 'lainnya', idNo: '' }]
      )
    ).toEqual([])
  })
})
