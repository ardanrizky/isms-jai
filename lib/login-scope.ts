// lib/login-scope.ts
// Aturan keterhubungan akun dengan pilihan Departemen/Section di form login.
// NULL/NULL = "Pusat / Non-Departemen".

export type LoginScope = { departmentId: number | null; sectionId: number | null }
export type AccountScope = { department_id: number | null; section_id: number | null }
export type LoginAccountType = 'admin_isms' | 'admin_security' | 'section' | 'admin_it' | 'approver'

export function parseLoginAccountType(value: unknown): LoginAccountType | null {
  return value === 'admin_isms' || value === 'admin_security' || value === 'section' || value === 'admin_it' || value === 'approver'
    ? value
    : null
}

export function accountTypeMatches(role: string, accountType: LoginAccountType): boolean {
  if (accountType === 'admin_isms') return role === 'ism_admin'
  if (accountType === 'admin_security') return role === 'lobby' || role === 'security'
  if (accountType === 'admin_it') return role === 'it'
  if (accountType === 'approver') return role === 'approver'
  return role === 'section'
}

function idOrNull(value: unknown): number | null | 'invalid' {
  if (value === null || value === undefined || value === '' || value === 'pusat') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(n) && n > 0 ? n : 'invalid'
}

export function parseLoginScope(departmentRaw: unknown, sectionRaw: unknown): LoginScope | null {
  const departmentId = idOrNull(departmentRaw)
  const sectionId = idOrNull(sectionRaw)
  if (departmentId === 'invalid' || sectionId === 'invalid') return null
  if (departmentId === null) {
    return sectionId === null ? { departmentId: null, sectionId: null } : null
  }
  // Department-level scope (sectionId = null) is valid for departments without sub-sections (e.g. QA);
  // callers with DB access verify whether the selected department has sub-sections.
  return { departmentId, sectionId }
}

export function scopeMatches(account: AccountScope, scope: LoginScope): boolean {
  return (account.department_id ?? null) === scope.departmentId && (account.section_id ?? null) === scope.sectionId
}
