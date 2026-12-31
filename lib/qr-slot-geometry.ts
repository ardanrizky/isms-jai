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
 * Computes a compact horizontal date box (~1 text line tall) placed BELOW `slot`
 * within the same column — never to the right into a neighboring column.
 * Prioritizes a detected `/ /` baseline (`slashY`) at the bottom of the cell when present.
 */
export function defaultDateBoxBelow(
  slot: RectBox,
  options?: {
    pageRatio?: number
    slashY?: number | null
    colLeft?: number | null
    colRight?: number | null
    bottomLimit?: number | null
  },
): RectBox {
  const safeRatio = Number.isFinite(options?.pageRatio) && (options?.pageRatio ?? 0) > 0 ? options!.pageRatio! : 1.414
  const minH = 0.013
  const maxH = 0.024
  // ~14pt on A4 (0.0166) or proportional to QR width when QR is small/large
  const lineH = Math.min(Math.max((slot.w / safeRatio) * 0.27, minH), maxH)

  let x = slot.x
  let w = slot.w
  if (options?.colLeft != null && options?.colRight != null && options.colRight - options.colLeft > 0.02) {
    const span = options.colRight - options.colLeft
    const pad = Math.min(0.008, span * 0.06)
    const maxColW = Math.max(0.02, span - 2 * pad)
    w = Math.min(Math.max(slot.w, maxColW * 0.92), maxColW)
    x = Math.min(Math.max((options.colLeft + options.colRight - w) / 2, options.colLeft + pad), options.colRight - pad - w)
  }

  const minY = slot.y + slot.h + 0.003
  const maxBottom = options?.bottomLimit != null ? Math.min(0.99, options.bottomLimit - 0.002) : 0.99
  const availBelow = maxBottom - minY
  const h = availBelow > 0.008 ? Math.min(lineH, availBelow) : lineH

  let y: number
  if (options?.slashY != null && Number.isFinite(options.slashY) && options.slashY > minY) {
    const candY = options.slashY - h * 0.72
    y = Math.min(Math.max(candY, minY), Math.max(minY, maxBottom - h))
  } else {
    const gap = 0.004
    const candY = slot.y + slot.h + gap
    y = candY + h <= maxBottom ? candY : Math.max(minY, maxBottom - h)
  }
  y = Math.min(Math.max(y, 0), 1 - h)
  x = Math.min(Math.max(x, 0), 1 - w)
  return { x, y, w, h }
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

