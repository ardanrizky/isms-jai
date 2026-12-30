import { describe, expect, it, vi } from 'vitest'

const executed: { sql: string; params: unknown[] }[] = []
vi.mock('@/lib/db', () => ({
  query: async (sql: string, params: unknown[] = []) => {
    executed.push({ sql, params })
    return { rows: [] }
  },
}))

describe('parseCompanions & replaceCompanions (unlimited companions)', async () => {
  const { parseCompanions, replaceCompanions } = await import('./registration-companions')

  it('keeps filled rows, drops blank rows, rejects half-filled and bad input', () => {
    expect(parseCompanions(undefined)).toBeNull()
    expect(parseCompanions([{ name: ' Budi ', idNo: '3171' }, { name: '', idNo: '' }])).toEqual([{ name: 'Budi', id_no: '3171' }])
    expect(parseCompanions([{ name: ' Budi ', idNo: '3171', cardBarcode: 'SEC-V-02' }])).toEqual([{ name: 'Budi', id_no: '3171', card_barcode: 'SEC-V-02' }])
    expect(parseCompanions([{ name: 'Budi', idNo: '' }])).toBeUndefined()
    expect(parseCompanions('x')).toBeUndefined()
  })

  it('accepts more than 20 companions without truncation (25 and 50 members)', async () => {
    for (const count of [25, 50]) {
      const payload = Array.from({ length: count }, (_, i) => ({
        name: `Peserta ${i + 1}`,
        idNo: `320101010101${String(i + 1).padStart(4, '0')}`,
        cardBarcode: `SEC-V-${String(i + 1).padStart(2, '0')}`,
      }))
      const parsed = parseCompanions(payload)
      expect(parsed).toHaveLength(count)
      expect(parsed![0]).toMatchObject({ name: 'Peserta 1', card_barcode: 'SEC-V-01' })
      expect(parsed![count - 1]).toMatchObject({ name: `Peserta ${count}`, card_barcode: `SEC-V-${String(count).padStart(2, '0')}` })

      executed.length = 0
      await replaceCompanions(99, parsed!)
      const insertCall = executed.find((q) => q.sql.startsWith('INSERT INTO registration_ids'))
      expect(insertCall).toBeDefined()
      // 1 registration_id + 3 params (name, id_no, card_barcode) per companion
      expect(insertCall!.params).toHaveLength(1 + count * 3)
    }
  })
})
