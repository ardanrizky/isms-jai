import { describe, expect, it } from 'vitest'
import { canRoleOpenPath, homePathForRole } from './role-home'

describe('role home routing', () => {
  it('maps each role to its landing page', () => {
    expect(homePathForRole('section')).toBe('/')
    expect(homePathForRole('security')).toBe('/security')
    expect(homePathForRole('lobby')).toBe('/security')
    expect(homePathForRole('approver')).toBe('/persetujuan-saya')
    expect(homePathForRole('it')).toBe('/kelola-izin-alat-it')
    expect(homePathForRole('ism_admin')).toBe('/')
  })

  it('only lets the matching role open section/security deep links', () => {
    expect(canRoleOpenPath('section', '/section')).toBe(true)
    expect(canRoleOpenPath('ism_admin', '/section')).toBe(false)
    expect(canRoleOpenPath('section', '/security')).toBe(false)
    expect(canRoleOpenPath('security', '/security')).toBe(true)
    expect(canRoleOpenPath('ism_admin', '/security')).toBe(true)
    expect(canRoleOpenPath('section', '//evil.example')).toBe(false)
    expect(canRoleOpenPath('ism_admin', '/dashboard-admin')).toBe(true)
  })
})
