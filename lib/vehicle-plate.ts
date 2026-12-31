// lib/vehicle-plate.ts
// Normalization helper for optional guest vehicle license plate numbers.

/**
 * Normalizes an optional vehicle plate string by trimming, collapsing spaces,
 * and uppercasing. Returns null when blank or non-string.
 */
export function normalizeVehiclePlate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value.trim().replace(/\s+/g, ' ').toUpperCase()
  if (!cleaned) return null
  return cleaned.slice(0, 32)
}

