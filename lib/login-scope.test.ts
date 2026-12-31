import { describe, expect, it } from 'vitest'
import { accountTypeMatches, parseLoginAccountType, parseLoginScope, scopeMatches } from './login-scope'

describe('login scope', () => {
  it('parses Pusat (null/null), department + section, and department without sub-section', () => {
    expect(parseLoginScope(null, null)).toEqual({ departmentId: null, sectionId: null })
    expect(parseLoginScope(2, 5)).toEqual({ departmentId: 2, sectionId: 5 })
    expect(parseLoginScope('2', '5')).toEqual({ departmentId: 2, sectionId: 5 })
    expect(parseLoginScope(2, null)).toEqual({ departmentId: 2, sectionId: null })
  })

  it('rejects incomplete or invalid selections', () => {
    expect(parseLoginScope(null, 5)).toBeNull()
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

  it('parses and matches the selected account type', () => {
    expect(parseLoginAccountType('admin_isms')).toBe('admin_isms')
    expect(parseLoginAccountType('admin_security')).toBe('admin_security')
    expect(parseLoginAccountType('admin_it')).toBe('admin_it')
    expect(parseLoginAccountType('approver')).toBe('approver')
    expect(parseLoginAccountType('')).toBeNull()
    expect(parseLoginAccountType('unknown')).toBeNull()
    expect(accountTypeMatches('ism_admin', 'admin_isms')).toBe(true)
    expect(accountTypeMatches('lobby', 'admin_security')).toBe(true)
    expect(accountTypeMatches('security', 'admin_security')).toBe(true)
    expect(accountTypeMatches('section', 'section')).toBe(true)
    expect(accountTypeMatches('lobby', 'section')).toBe(false)
    expect(accountTypeMatches('section', 'admin_security')).toBe(false)
    expect(accountTypeMatches('it', 'admin_it')).toBe(true)
    expect(accountTypeMatches('approver', 'approver')).toBe(true)
    expect(accountTypeMatches('approver', 'admin_it')).toBe(false)
    expect(accountTypeMatches('it', 'approver')).toBe(false)
    expect(accountTypeMatches('ism_admin', 'admin_security')).toBe(false)
    expect(accountTypeMatches('lobby', 'admin_isms')).toBe(false)
  })
})
