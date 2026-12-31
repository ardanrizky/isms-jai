import { describe, expect, it } from 'vitest'
import { findGuestDuplicateDetails, findGuestDuplicates } from '@/components/kiosk/guest-form-fields'

describe('findGuestDuplicates', () => {
  it('warns when a companion repeats the main guest name and ID', () => {
    const warnings = findGuestDuplicates(
      { name: 'Randi', idType: 'ktp', idNo: '3171000000000201' },
      [{ name: ' randi ', idType: 'ktp', idNo: '3171-0000-0000-0201' }]
    )
    expect(warnings).toEqual(['Nama dan nomor identitas Anggota Rombongan #2 sama dengan Tamu Utama.'])
  })

  it('warns for duplicate names or IDs separately, and ignores empty rows', () => {
    expect(
      findGuestDuplicates(
        { name: 'Randi', idType: 'ktp', idNo: '3171000000000201' },
        [{ name: 'RANDI', idType: 'ktp', idNo: '3171000000000999' }]
      )
    ).toEqual(['Nama Anggota Rombongan #2 sama dengan Tamu Utama.'])

    expect(
      findGuestDuplicates(
        { name: 'Randi', idType: 'ktp', idNo: '3171000000000201' },
        [{ name: 'Budi', idType: 'ktp', idNo: '3171000000000201' }]
      )
    ).toEqual(['Nomor identitas Anggota Rombongan #2 sama dengan Tamu Utama.'])

    expect(
      findGuestDuplicates(
        { name: '', idType: 'ktp', idNo: '' },
        [{ name: '', idType: 'ktp', idNo: '' }]
      )
    ).toEqual([])
  })

  it('maps detailed warnings to the duplicate entry and unique ID flag', () => {
    const details = findGuestDuplicateDetails(
      { name: 'Randi', idType: 'ktp', idNo: '3171000000000201' },
      [
        { name: 'Budi', idType: 'ktp', idNo: '3171000000000999' },
        { name: 'Sinta', idType: 'ktp', idNo: '3171 0000 0000 0201' },
      ]
    )
    expect(details).toHaveLength(1)
    expect(details[0]).toMatchObject({ entryIndex: 2, who: 'Anggota Rombongan #3', sameId: true, sameName: false })
  })
})
