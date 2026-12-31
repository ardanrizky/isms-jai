import { describe, expect, it } from 'vitest'
import { normalizeVehiclePlate } from '@/lib/vehicle-plate'

describe('normalizeVehiclePlate', () => {
  it('returns null for empty, whitespace-only, or non-string inputs', () => {
    expect(normalizeVehiclePlate(undefined)).toBeNull()
    expect(normalizeVehiclePlate(null)).toBeNull()
    expect(normalizeVehiclePlate('')).toBeNull()
    expect(normalizeVehiclePlate('   \t\n  ')).toBeNull()
    expect(normalizeVehiclePlate(1234)).toBeNull()
  })

  it('trims, collapses inner whitespace, and uppercases vehicle plate strings', () => {
    expect(normalizeVehiclePlate('  b   1234   abc  ')).toBe('B 1234 ABC')
    expect(normalizeVehiclePlate('w 5678 xy')).toBe('W 5678 XY')
  })

  it('truncates excessively long plate inputs safely to 32 characters', () => {
    const longInput = 'B 1234 ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    const normalized = normalizeVehiclePlate(longInput)
    expect(normalized).not.toBeNull()
    expect(normalized!.length).toBe(32)
  })
})

