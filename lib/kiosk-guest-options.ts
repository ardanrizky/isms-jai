// lib/kiosk-guest-options.ts
// Shared types, normalization, and dropdown helpers for Security PIC JAI & Purpose options.

export const KIOSK_OPTION_CATEGORIES = ['pic', 'purpose'] as const
export type KioskOptionCategory = (typeof KIOSK_OPTION_CATEGORIES)[number]

export type KioskGuestOption = {
  id: number
  category: KioskOptionCategory
  label: string
  created_at: string
  updated_at: string
}

export const OTHERS_OPTION_VALUE = '__OTHERS__'

export function isValidOptionCategory(value: unknown): value is KioskOptionCategory {
  return value === 'pic' || value === 'purpose'
}

/**
 * Normalizes a master option label by trimming and collapsing whitespace.
 * Returns null if blank or longer than 150 characters after normalization.
 */
export function normalizeKioskOptionLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const cleaned = raw.trim().replace(/\s+/g, ' ')
  if (!cleaned) return null
  return cleaned.slice(0, 150)
}

/**
 * Maps an existing string value (e.g. from legacy records or autofill) into
 * dropdown + manual "Others" input state without losing non-matching values.
 */
export function resolveDropdownOrOtherState(
  currentValue: string,
  options: KioskGuestOption[]
): { selected: string; custom: string } {
  const trimmed = currentValue.trim()
  if (options.length === 0) {
    return { selected: OTHERS_OPTION_VALUE, custom: currentValue }
  }
  if (!trimmed || trimmed === '-') {
    return { selected: '', custom: '' }
  }
  const match = options.find((opt) => opt.label.trim().toLowerCase() === trimmed.toLowerCase())
  if (match) {
    return { selected: match.label, custom: '' }
  }
  return { selected: OTHERS_OPTION_VALUE, custom: currentValue }
}

/** Computes the final trimmed string value from dropdown + manual "Others" input. */
export function resolveFinalDropdownValue(
  selected: string,
  custom: string,
  optionsCount: number
): string {
  if (optionsCount === 0 || selected === OTHERS_OPTION_VALUE) {
    return custom.trim()
  }
  return selected.trim()
}

/**
 * Resolves a prefilled PIC JAI value strictly against the master PIC list
 * (no "Others" fallback for new registrations). Returns matching label or ''.
 */
export function resolveMasterOnlySelection(
  currentValue: string,
  options: KioskGuestOption[]
): string {
  const trimmed = currentValue.trim()
  if (!trimmed || trimmed === '-') return ''
  const match = options.find((opt) => opt.label.trim().toLowerCase() === trimmed.toLowerCase())
  return match ? match.label : ''
}

/**
 * Builds dropdown options for DetailPanel edit mode so legacy PIC values that
 * are not in the master list stay preserved as a selectable option without "Others".
 */
export function buildEditablePicOptions(
  currentValue: string,
  options: KioskGuestOption[]
): Array<{ value: string; label: string }> {
  const list = options.map((opt) => ({ value: opt.label, label: opt.label }))
  const trimmed = currentValue.trim()
  if (!trimmed || trimmed === '-') return list
  const exists = list.some((opt) => opt.value.trim().toLowerCase() === trimmed.toLowerCase())
  return exists ? list : [{ value: trimmed, label: trimmed }, ...list]
}

