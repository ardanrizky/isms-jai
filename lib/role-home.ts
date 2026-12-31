// Default landing path per role and role checks for deep links after login.
export function homePathForRole(role?: string | null): string {
  // Section accounts always land on the portal home first; /section is opened from the menu.
  if (role === 'section') return '/'
  if (role === 'lobby' || role === 'security') return '/security'
  if (role === 'approver') return '/persetujuan-saya'
  if (role === 'it') return '/kelola-izin-alat-it'
  return '/'
}

export function canRoleOpenPath(role: string | null | undefined, path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false
  if (path === '/section' || path.startsWith('/section?') || path.startsWith('/section/')) return role === 'section'
  if (path === '/security' || path.startsWith('/security?') || path.startsWith('/security/')) {
    return role === 'lobby' || role === 'security' || role === 'ism_admin'
  }
  return true
}
