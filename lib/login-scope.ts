// lib/login-scope.ts
// Aturan keterhubungan akun dengan pilihan Departemen/Section di form login.
// NULL/NULL = "Pusat / Non-Departemen".

export type LoginScope = { departmentId: number | null; sectionId: number | null }
export type AccountScope = { department_id: number | null; section_id: number | null }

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
  // ponytail: section wajib saat departemen dipilih; longgarkan di sini kalau nanti butuh akun tingkat departemen.
  if (sectionId === null) return null
  return { departmentId, sectionId }
}

export function scopeMatches(account: AccountScope, scope: LoginScope): boolean {
  return (account.department_id ?? null) === scope.departmentId && (account.section_id ?? null) === scope.sectionId
}
