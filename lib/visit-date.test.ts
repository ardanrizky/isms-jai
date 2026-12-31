import { describe, expect, it } from 'vitest'
import { parseVisitDate, todayVisitDate } from './visit-date'

describe('todayVisitDate', () => {
  it('formats local year-month-day with zero padding', () => {
    expect(todayVisitDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
    expect(todayVisitDate(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31')
  })
})

describe('parseVisitDate', () => {
  it('accepts real dates, treats empty as walk-in, rejects the rest', () => {
    expect(parseVisitDate('2026-10-27')).toBe('2026-10-27')
    expect(parseVisitDate('')).toBeNull()
    expect(parseVisitDate(undefined)).toBeNull()
    expect(parseVisitDate('2026-02-31')).toBeUndefined()
    expect(parseVisitDate('27-10-2026')).toBeUndefined()
    expect(parseVisitDate(20261027)).toBeUndefined()
  })
})
