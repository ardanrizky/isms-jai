import { describe, expect, it } from 'vitest'
import { parseLoginScope, scopeMatches } from './login-scope'

describe('login scope', () => {
  it('parses Pusat (null/null) and department + section', () => {
    expect(parseLoginScope(null, null)).toEqual({ departmentId: null, sectionId: null })
    expect(parseLoginScope(2, 5)).toEqual({ departmentId: 2, sectionId: 5 })
    expect(parseLoginScope('2', '5')).toEqual({ departmentId: 2, sectionId: 5 })
  })

  it('rejects incomplete or invalid selections', () => {
    expect(parseLoginScope(null, 5)).toBeNull()
    expect(parseLoginScope(2, null)).toBeNull()
    expect(parseLoginScope(0, 5)).toBeNull()
    expect(parseLoginScope('abc', 5)).toBeNull()
  })

  it('requires the account binding to match exactly', () => {
    const pusat = { department_id: null, section_id: null }
    const pgaIr = { department_id: 2, section_id: 5 }
    expect(scopeMatches(pusat, { departmentId: null, sectionId: null })).toBe(true)
    expect(scopeMatches(pusat, { departmentId: 2, sectionId: 5 })).toBe(false)
    expect(scopeMatches(pgaIr, { departmentId: 2, sectionId: 5 })).toBe(true)
    expect(scopeMatches(pgaIr, { departmentId: 2, sectionId: 6 })).toBe(false)
    expect(scopeMatches(pgaIr, { departmentId: 3, sectionId: 5 })).toBe(false)
    expect(scopeMatches(pgaIr, { departmentId: null, sectionId: null })).toBe(false)
  })
})
