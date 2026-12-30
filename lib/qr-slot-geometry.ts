// lib/qr-slot-geometry.ts
//
// Pure geometry helpers shared by SignatureSlotEditor (browser) and
// procedure-esign-pdf (server) so QR boxes stay strictly 1:1 square on the
// physical page, never overflow narrow cells, and stay upright on rotated
// PDF pages (0°, 90°, 180°, 270°).

export type RectBox = { x: number; y: number; w: number; h: number }

/**
 * Resizes a QR box in displayed-page fractions while keeping a 1:1 square
 * aspect ratio on the physical page (`w * pageW === h * pageH`, i.e. `h = w / pageRatio`).
 */
export function resizeSquareSlot(
  orig: RectBox,
  dx: number,
  dy: number,
  pageRatio: number,
  minW = 0.02,
): { w: number; h: number } {
  const safeRatio = Number.isFinite(pageRatio) && pageRatio > 0 ? pageRatio : 1.414
  const maxW = Math.max(0.005, Math.min(1 - orig.x, (1 - orig.y) * safeRatio))
  const effectiveMinW = Math.min(minW, maxW)

  const candFromX = orig.w + dx
  const candFromY = (orig.h + dy) * safeRatio
  const chosen = Math.abs(dx) >= Math.abs(dy * safeRatio) ? candFromX : candFromY

  const w = Math.min(Math.max(chosen, effectiveMinW), maxW)
  const h = w / safeRatio
  return { w, h }
}

/**
 * Shrinks a rectangular cell box into a centered 1:1 physical square inside it.
 */
export function normalizeSquareBox(box: RectBox, pageRatio: number): RectBox {
  const safeRatio = Number.isFinite(pageRatio) && pageRatio > 0 ? pageRatio : 1.414
  const wFromH = box.h * safeRatio
  const w = Math.min(box.w, wFromH)
  const h = w / safeRatio
  return {
    x: box.x + (box.w - w) / 2,
    y: box.y + (box.h - h) / 2,
    w,
    h,
  }
}

export type QrDrawLayout = {
  size: number
  labelH: number
  labelFontSize: number
  qrOffsetX: number
  qrOffsetTop: number
}

/**
 * Computes how a square QR fits inside a box measured in displayed points
 * (`dispBoxW × dispBoxH`). No bottom caption/code space is reserved: the QR is
 * centered both vertically and horizontally with clean padding inside the box
 * so it never touches table lines or column titles.
 */
export function computeQrDrawLayout(
  dispBoxW: number,
  dispBoxH: number,
  _hasLabel = false,
  noQr = false,
): QrDrawLayout {
  if (!Number.isFinite(dispBoxW) || !Number.isFinite(dispBoxH) || dispBoxW <= 0 || dispBoxH <= 0 || noQr) {
    return { size: 0, labelH: 0, labelFontSize: 0, qrOffsetX: 0, qrOffsetTop: 0 }
  }
  const maxFit = Math.min(dispBoxW, dispBoxH)
  const size = maxFit * 0.90
  const qrOffsetX = (dispBoxW - size) / 2
  const qrOffsetTop = (dispBoxH - size) / 2
  return { size, labelH: 0, labelFontSize: 0, qrOffsetX, qrOffsetTop }
}

/**
 * Maps a QR box in displayed-page fractions `[0..1]` into the displayed
 * bottom-left anchor `(uBl, vBl)` for `pdfPage.drawImage(..., { rotate: degrees(rotation) })`.
 */
export function qrAnchorInDisplayedSpace(
  slot: RectBox,
  dispPageW: number,
  dispPageH: number,
  layout: QrDrawLayout,
) {
  const boxW = slot.w * dispPageW
  const boxH = slot.h * dispPageH
  // Bottom-left of the QR in displayed-page fractions (top-left origin):
  const uBl = slot.x + layout.qrOffsetX / dispPageW
  const vBl = slot.y + (layout.qrOffsetTop + layout.size) / dispPageH
  const uCenter = slot.x + boxW / 2 / dispPageW
  const vLabelBaseline = slot.y + (boxH - 1.5) / dispPageH
  return { uBl, vBl, uCenter, vLabelBaseline }
}

/**
 * Checks whether template slash offsets `[s1, s2]` fit safely inside `boxWidthPt`.
 * Prevents drawing slash-formatted dates outside a resized or non-template date box.
 */
export function slashPositionsFitBox(
  slashes: [number, number] | null | undefined,
  boxWidthPt: number,
): slashes is [number, number] {
  if (!slashes || !Number.isFinite(boxWidthPt)) return false
  const [s1, s2] = slashes
  return Number.isFinite(s1) && Number.isFinite(s2) && s1 > 6 && s2 > s1 + 8 && s2 < boxWidthPt - 6
}

const SLOT_CONFIDENCE_REASONS: Record<string, string> = {
  headings_not_found: 'kotak tanda tangan tidak terdeteksi otomatis',
  scanned_no_text: 'PDF berupa hasil scan tanpa teks',
  table_lines_not_found: 'garis tabel tanda tangan tidak terdeteksi',
  fallback_corner: 'posisi masih memakai perkiraan sudut halaman',
  auto_detection_failed: 'deteksi otomatis gagal',
}

/**
 * Translates internal auto-detection reason codes into concise Indonesian text
 * safe for wrapping in admin register tables.
 */
export function formatSlotConfidenceReason(reason?: string | null): string {
  if (!reason) return 'perlu verifikasi posisi manual'
  return SLOT_CONFIDENCE_REASONS[reason] ?? 'perlu verifikasi posisi manual'
}

