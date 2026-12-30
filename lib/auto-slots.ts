// lib/auto-slots.ts
//
// Automatic QR signature slot detection for controlled ISMS documents:
// reads BOTH the PDF text layer AND vector table borders (lines/rectangles
// extracted from pdfjs-dist `getOperatorList()`) so QR boxes land accurately
// inside the actual drawn cells across 2-column, 3-column, 4-column, and
// narrow A3 landscape sheets without manual adjustment on most digital PDFs.
//
// Returns a `confidence: 'high' | 'low'` indicator with a short `reason`
// (`matched_vector_table`, `scanned_no_text`, `table_lines_not_found`,
// `headings_not_found`, `fallback_corner`) so the UI only alerts the admin
// when manual review via "Atur Ulang Posisi QR" is advisable.

import 'server-only'
import path from 'path'
import { readFile } from 'fs/promises'
import { STORAGE_ROOT } from '@/lib/storage'
import type { SignatureSlot } from '@/lib/procedure-approval'
import { defaultDateBoxBelow, normalizeSquareBox } from '@/lib/qr-slot-geometry'
import { reviewBoxesForRoles } from '@/lib/review-form'

export type DetectionConfidence = 'high' | 'low'
export type DetectionReason =
  | 'matched_vector_table'
  | 'scanned_no_text'
  | 'table_lines_not_found'
  | 'headings_not_found'
  | 'fallback_corner'

// A heading or a position title reduced to what it stands for: "PREPARED",
// "CHECKED", "APPROVED", "APPROVED 1", … — null when it is neither.
export function signatureKey(text: string): string | null {
  const t = text.toUpperCase().replace(/\(.*?\)/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim()
  if (!t || t.length > 24) return null
  const number = t.match(/\b(\d)\b/)?.[1]
  const base = /^(PREPARED|PREPARE|DIBUAT)( BY| OLEH)?( \d)?$/.test(t) ? 'PREPARED'
    : /^(CHECKED|CHECK|DIPERIKSA)( BY| OLEH)?( \d)?$/.test(t) ? 'CHECKED'
      : /^(APPROVED|APPROVAL|APPROVE|DISETUJUI|MENYETUJUI)( BY| OLEH)?( \d)?$/.test(t) ? 'APPROVED'
        : null
  if (!base) return null
  return number ? `${base} ${number}` : base
}

// Which heading a position signs under: the same key, or — when only one of
// them carries a number — "APPROVED" for "APPROVED 1" and the other way round.
function headingFor(roleKey: string, headings: string[]): string | null {
  if (headings.includes(roleKey)) return roleKey
  if (/ 1$/.test(roleKey) && headings.includes(roleKey.slice(0, -2))) return roleKey.slice(0, -2)
  if (!/ \d$/.test(roleKey) && headings.includes(`${roleKey} 1`)) return `${roleKey} 1`
  return null
}

export type Heading = { key: string; page: number; pageW: number; pageH: number; cx: number; y: number; h: number }

export type VectorSegments = {
  page: number
  pageW: number
  pageH: number
  /** Horizontal segments in displayed-page fractions [0..1] */
  hLines: { y: number; x1: number; x2: number }[]
  /** Vertical segments in displayed-page fractions [0..1] */
  vLines: { x: number; y1: number; y2: number }[]
  /** Stroked rectangles in displayed-page fractions [0..1] */
  rects: { x: number; y: number; w: number; h: number }[]
}

// ─── Vector border extraction from pdfjs getOperatorList() ───

const DEFAULT_OPS = {
  save: 10,
  restore: 11,
  transform: 12,
  moveTo: 13,
  lineTo: 14,
  closePath: 18,
  rectangle: 19,
  stroke: 20,
  closeStroke: 21,
  fill: 22,
  eoFill: 23,
  fillStroke: 24,
  eoFillStroke: 25,
  closeFillStroke: 26,
  closeEOFillStroke: 27,
  endPath: 28,
  clip: 30,
  eoClip: 31,
  constructPath: 91,
} as const

function mulMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ]
}

function applyMatrix(m: number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/**
 * Extracts visible horizontal/vertical table borders and rectangles from a
 * pdf.js page operator list, mapped into displayed-page fractions `[0..1]`.
 * Captures both stroked borders (`stroke` / `closeStroke` / `fillStroke`) AND
 * thin filled border strips (`fill` / `eoFill`, which Excel/Word PDF exports emit),
 * while ignoring clipping paths (`clip` / `eoClip`).
 */
export function extractVectorSegments(
  opList: { fnArray: number[]; argsArray: unknown[] },
  page: number,
  viewportTransform: number[],
  pageW: number,
  pageH: number,
  ops: Partial<Record<keyof typeof DEFAULT_OPS, number>> = DEFAULT_OPS,
): VectorSegments {
  const O = { ...DEFAULT_OPS, ...ops }
  const hLines: VectorSegments['hLines'] = []
  const vLines: VectorSegments['vLines'] = []
  const rects: VectorSegments['rects'] = []
  if (!pageW || !pageH) return { page, pageW, pageH, hLines, vLines, rects }

  const stack: number[][] = []
  let ctm = [1, 0, 0, 1, 0, 0]

  type PendingSeg = { kind: 'line'; x1: number; y1: number; x2: number; y2: number } | { kind: 'rect'; x: number; y: number; w: number; h: number }
  let pending: PendingSeg[] = []
  let curX = 0
  let curY = 0
  let subStartX = 0
  let subStartY = 0

  const addSegsFromSubOps = (subOps: number[], coords: number[]) => {
    let ci = 0
    for (const op of subOps) {
      if (op === O.moveTo) {
        curX = coords[ci++] ?? 0
        curY = coords[ci++] ?? 0
        subStartX = curX
        subStartY = curY
      } else if (op === O.lineTo) {
        const nx = coords[ci++] ?? 0
        const ny = coords[ci++] ?? 0
        pending.push({ kind: 'line', x1: curX, y1: curY, x2: nx, y2: ny })
        curX = nx
        curY = ny
      } else if (op === O.closePath) {
        if (curX !== subStartX || curY !== subStartY) {
          pending.push({ kind: 'line', x1: curX, y1: curY, x2: subStartX, y2: subStartY })
          curX = subStartX
          curY = subStartY
        }
      } else if (op === O.rectangle) {
        const rx = coords[ci++] ?? 0
        const ry = coords[ci++] ?? 0
        const rw = coords[ci++] ?? 0
        const rh = coords[ci++] ?? 0
        pending.push({ kind: 'rect', x: rx, y: ry, w: rw, h: rh })
        curX = rx
        curY = ry
      } else if (op === 15 /* curveTo */) {
        ci += 6
      } else if (op === 16 || op === 17 /* curveTo2/3 */) {
        ci += 4
      }
    }
  }

  const flushPaint = (mode: 'stroke' | 'fill' | 'both') => {
    if (!pending.length) return
    const mat = mulMatrix(viewportTransform, ctm)
    for (const seg of pending) {
      if (seg.kind === 'line') {
        if (mode === 'fill') continue
        const [x1, y1] = applyMatrix(mat, seg.x1, seg.y1)
        const [x2, y2] = applyMatrix(mat, seg.x2, seg.y2)
        const dx = Math.abs(x2 - x1)
        const dy = Math.abs(y2 - y1)
        if (dy <= 2.5 && dx >= 8) {
          hLines.push({ y: ((y1 + y2) / 2) / pageH, x1: Math.min(x1, x2) / pageW, x2: Math.max(x1, x2) / pageW })
        } else if (dx <= 2.5 && dy >= 8) {
          vLines.push({ x: ((x1 + x2) / 2) / pageW, y1: Math.min(y1, y2) / pageH, y2: Math.max(y1, y2) / pageH })
        }
      } else {
        const [ax, ay] = applyMatrix(mat, seg.x, seg.y)
        const [bx, by] = applyMatrix(mat, seg.x + seg.w, seg.y + seg.h)
        const left = Math.min(ax, bx)
        const right = Math.max(ax, bx)
        const top = Math.min(ay, by)
        const bottom = Math.max(ay, by)
        const w = right - left
        const h = bottom - top
        const thinLineThreshold = 4.5
        if (w <= thinLineThreshold && h >= 8) {
          vLines.push({ x: ((left + right) / 2) / pageW, y1: top / pageH, y2: bottom / pageH })
        } else if (h <= thinLineThreshold && w >= 8) {
          hLines.push({ y: ((top + bottom) / 2) / pageH, x1: left / pageW, x2: right / pageW })
        } else if (mode !== 'fill' && w >= 10 && h >= 10) {
          const rect = { x: left / pageW, y: top / pageH, w: w / pageW, h: h / pageH }
          rects.push(rect)
          hLines.push({ y: rect.y, x1: rect.x, x2: rect.x + rect.w })
          hLines.push({ y: rect.y + rect.h, x1: rect.x, x2: rect.x + rect.w })
          vLines.push({ x: rect.x, y1: rect.y, y2: rect.y + rect.h })
          vLines.push({ x: rect.x + rect.w, y1: rect.y, y2: rect.y + rect.h })
        }
      }
    }
    pending = []
  }

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i]
    const args = opList.argsArray[i] as unknown[]
    if (fn === O.save) {
      stack.push([...ctm])
    } else if (fn === O.restore) {
      ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
    } else if (fn === O.transform && Array.isArray(args) && args.length >= 6) {
      ctm = mulMatrix(ctm, args.slice(0, 6) as number[])
    } else if (fn === O.constructPath && Array.isArray(args) && Array.isArray(args[0]) && Array.isArray(args[1])) {
      addSegsFromSubOps(args[0] as number[], args[1] as number[])
    } else if (fn === O.moveTo && Array.isArray(args)) {
      addSegsFromSubOps([O.moveTo], args as number[])
    } else if (fn === O.lineTo && Array.isArray(args)) {
      addSegsFromSubOps([O.lineTo], args as number[])
    } else if (fn === O.closePath) {
      addSegsFromSubOps([O.closePath], [])
    } else if (fn === O.rectangle && Array.isArray(args)) {
      addSegsFromSubOps([O.rectangle], args as number[])
    } else if (fn === O.stroke || fn === O.closeStroke) {
      flushPaint('stroke')
    } else if (fn === O.fillStroke || fn === O.eoFillStroke || fn === O.closeFillStroke || fn === O.closeEOFillStroke) {
      flushPaint('both')
    } else if (fn === O.fill || fn === O.eoFill) {
      flushPaint('fill')
    } else if (fn === O.clip || fn === O.eoClip || fn === O.endPath) {
      pending = []
    }
  }

  return { page, pageW, pageH, hLines, vLines, rects }
}

/**
 * Finds the drawn table column `[xLeft, xRight]` around `cx` at vertical range
 * `[yMin, yMax]` using vector borders on that page.
 */
function findColumnBounds(
  vectors: VectorSegments | undefined,
  cx: number,
  yMin: number,
  yMax: number,
): { xLeft: number; xRight: number } | null {
  if (!vectors) return null
  const matchingV = vectors.vLines.filter((v) => v.y2 >= yMin && v.y1 <= yMax && v.y2 - v.y1 >= 0.02)
  const lefts = matchingV.filter((v) => v.x < cx - 0.005 && cx - v.x < 0.35).sort((a, b) => b.x - a.x)
  const rights = matchingV.filter((v) => v.x > cx + 0.005 && v.x - cx < 0.35).sort((a, b) => a.x - b.x)
  if (!lefts.length || !rights.length) return null
  const xLeft = lefts[0].x
  const xRight = rights[0].x
  if (xRight - xLeft < 0.02) return null
  return { xLeft, xRight }
}

/**
 * Finds horizontal cell bounds `[yTop, yBottom]` for a signature box located below
 * `headY` inside column `[xLeft, xRight]`.
 */
function findCellVerticalBounds(
  vectors: VectorSegments | undefined,
  xLeft: number,
  xRight: number,
  headY: number,
  maxBottom: number,
): { yTop: number; yBottom: number; hasHeaderDivider: boolean } | null {
  if (!vectors) return null
  const cx = (xLeft + xRight) / 2
  const span = xRight - xLeft
  const coveringH = vectors.hLines
    .filter((h) => h.x1 <= cx + span * 0.2 && h.x2 >= cx - span * 0.2 && h.x2 - h.x1 >= span * 0.5)
    .sort((a, b) => a.y - b.y)

  const headerBottom = coveringH.find((h) => h.y > headY + 0.002 && h.y < headY + 0.045)
  const yTop = headerBottom ? headerBottom.y : headY + 0.01
  const boxBottom = coveringH.find((h) => h.y > yTop + 0.02 && h.y <= maxBottom)
  if (!boxBottom) return null
  return { yTop, yBottom: boxBottom.y, hasHeaderDivider: !!headerBottom }
}

// The widest a QR is drawn, in points, however roomy the box.
const QR_MAX = 46
const QR_MIN = 22
// Width of one signature box on the template, as a share of the page width —
// used when there is only one heading to measure from.
const DEFAULT_COLUMN = 0.0675

// The boxes sit in one row: the row (page + baseline) with the most different
// headings, and the width of one box (the gap between neighbouring headings).
export function signatureRow(headings: Heading[]): { row: Heading[]; column: number } {
  const rows = new Map<string, Heading[]>()
  for (const h of headings) {
    const id = `${h.page}:${Math.round(h.y * 100)}`
    if (!(rows.get(id) ?? []).some((other) => other.key === h.key)) rows.set(id, [...(rows.get(id) ?? []), h])
  }
  const row = [...rows.values()].sort((a, b) => b.length - a.length)[0] ?? []
  const centres = row.map((h) => h.cx).sort((a, b) => a - b)
  const gaps = centres.slice(1).map((c, i) => c - centres[i]).filter((g) => g > 0.01)
  return { row, column: gaps.length ? Math.min(...gaps) : DEFAULT_COLUMN }
}

/** The position that signs under a heading (null = nobody chosen for that box). */
export function roleForHeading<T extends { title: string }>(heading: Heading, row: Heading[], roles: T[]): T | null {
  const keys = row.map((h) => h.key)
  return roles.find((role) => { const key = signatureKey(role.title); return !!key && headingFor(key, keys) === heading.key }) ?? null
}

/**
 * QR spots from the headings found on the pages (pure, for testing).
 * When `vectors` are provided, fits each QR inside its real drawn column and
 * vertical cell borders.
 */
export function slotsFromHeadings(
  headings: Heading[],
  roles: { code: string; title: string }[],
  vectors?: VectorSegments[],
): SignatureSlot[] {
  const { row, column } = signatureRow(headings)
  if (!row.length) return []

  const slots: SignatureSlot[] = []
  for (const role of roles) {
    const roleKey = signatureKey(role.title)
    const heading = roleKey ? row.find((h) => h.key === headingFor(roleKey, row.map((r) => r.key))) : undefined
    if (!heading) continue

    const pageVec = vectors?.find((v) => v.page === heading.page)
    const colBounds = findColumnBounds(pageVec, heading.cx, heading.y - 0.02, heading.y + 0.16)
    const cellBounds = colBounds
      ? findCellVerticalBounds(pageVec, colBounds.xLeft, colBounds.xRight, heading.y, Math.min(0.985, heading.y + 0.2))
      : null

    if (colBounds && cellBounds) {
      const cellW = (colBounds.xRight - colBounds.xLeft) * heading.pageW
      const cellH = (cellBounds.yBottom - cellBounds.yTop) * heading.pageH
      const side = Math.min(QR_MAX, cellW * 0.86, cellH * 0.86)
      if (side >= 14) {
        const w = side / heading.pageW
        const h = side / heading.pageH
        const x = (colBounds.xLeft + colBounds.xRight) / 2 - w / 2
        const y = (cellBounds.yTop + cellBounds.yBottom) / 2 - h / 2
        slots.push({ role_code: role.code, page: heading.page, x: Math.min(Math.max(x, 0), 1 - w), y: Math.min(Math.max(y, 0), 1 - h), w, h, date: null })
        continue
      }
    }

    // Fallback: heading spacing without vector borders
    const top = heading.y + (Math.max(heading.h * heading.pageH, 7) + 3) / heading.pageH
    const room = (0.985 - top) * heading.pageH
    const boxW = colBounds ? (colBounds.xRight - colBounds.xLeft) * heading.pageW : column * heading.pageW
    const side = Math.min(QR_MAX, boxW * 0.8, room)
    if (side < QR_MIN) continue
    const w = side / heading.pageW
    const cx = colBounds ? (colBounds.xLeft + colBounds.xRight) / 2 : heading.cx
    slots.push({ role_code: role.code, page: heading.page, x: Math.min(Math.max(cx - w / 2, 0), 1 - w), y: top, w, h: side / heading.pageH, date: null })
  }
  return slots
}

/** A QR spot (and its date box) as drawn on a template, with the box heading it belongs under. */
export type TemplateSpot = { role_code: string; heading: { key: string; cx: number; y: number }; slot: Omit<SignatureSlot, 'role_code'> }

export function slotsOnTemplate(headings: Heading[], spots: TemplateSpot[]): SignatureSlot[] {
  const { row } = signatureRow(headings)
  const keys = row.map((h) => h.key)
  return spots.flatMap((spot): SignatureSlot[] => {
    const heading = row.find((h) => h.key === headingFor(spot.heading.key, keys))
    if (!heading) return []
    const dx = heading.cx - spot.heading.cx
    const dy = heading.y - spot.heading.y
    if (Math.abs(dx) > 0.12 || Math.abs(dy) > 0.2) return []
    const { slot } = spot
    if (slot.x + dx < 0 || slot.x + slot.w + dx > 1 || slot.y + dy < 0 || slot.y + slot.h + dy > 1) return []
    return [{ ...slot, role_code: spot.role_code, page: heading.page, x: slot.x + dx, y: slot.y + dy, date: slot.date ? { ...slot.date, x: slot.date.x + dx, y: slot.date.y + dy } : null }]
  })
}

export async function detectTemplateSlots(filePath: string, spots: TemplateSpot[]): Promise<SignatureSlot[]> {
  return slotsOnTemplate(headingsOf(await readText(filePath)), spots)
}

// ─── The Form Review's signature boxes, measured on text + vector borders ───

export type ReviewBoxName = 'approval' | 'checked' | 'prepared'
const REVIEW_HEADING: Record<ReviewBoxName, RegExp> = {
  approval: /^(approval|approved|disetujui|menyetujui)(\s+(by|oleh))?\s*:?$/i,
  checked: /^(checked|check|diperiksa)(\s+(by|oleh))?\s*:?$/i,
  prepared: /^(prepared|prepare|dibuat)(\s+(by|oleh))?\s*:?$/i,
}
// The template's box, in points: its width, heading baseline → date baseline,
// heading baseline → QR top, QR size, date baseline → date box top, date box
// height, and the date box's inset from the box sides.
const T = { col: 82.5, rows: 80, qrTop: 7.6, qr: 56, dateTop: 10.9, dateH: 14, inset: 4 }

export type ReviewFormLayout = {
  slots: Partial<Record<ReviewBoxName, Omit<SignatureSlot, 'role_code'>>>
  /** Where the form's two date slashes are, in points from the date box's left edge. */
  dateSlashes: [number, number] | null
  confidence: DetectionConfidence
  reason: DetectionReason
}

/**
 * Finds the Form Review signature boxes in `items`, refined by vector table
 * borders in `vectors` when available. Works for 2-column (`Approval | Prepared`)
 * and 3-column (`Approval | Checked | Prepared`) layouts on any page.
 */
export function reviewFormLayout(items: TextItem[], vectors?: VectorSegments[]): ReviewFormLayout | null {
  const candidates: { box: ReviewBoxName; item: TextItem }[] = []
  for (const item of items) {
    const trimmed = item.str.trim()
    for (const box of Object.keys(REVIEW_HEADING) as ReviewBoxName[]) {
      if (REVIEW_HEADING[box].test(trimmed)) {
        candidates.push({ box, item })
        break
      }
    }
  }
  if (!candidates.length) return null

  const rows: { page: number; y: number; entries: { box: ReviewBoxName; item: TextItem }[] }[] = []
  for (const entry of candidates) {
    const existing = rows.find(
      (r) => r.page === entry.item.page && Math.abs(r.y - entry.item.y) < 0.012 && !r.entries.some((e) => e.box === entry.box),
    )
    if (existing) {
      existing.entries.push(entry)
    } else {
      rows.push({ page: entry.item.page, y: entry.item.y, entries: [entry] })
    }
  }
  rows.sort((a, b) => (b.entries.length - a.entries.length) || (b.page - a.page) || (b.y - a.y))
  const best = rows[0]
  if (!best) return null

  const page = best.page
  const row = best.entries
  const { pageW: P, pageH: H } = row[0].item
  const pageVec = vectors?.find((v) => v.page === page)
  const centers = row.map((h) => h.item.cx).sort((a, b) => a - b)
  const gaps = centers.slice(1).map((c, i) => c - centers[i]).filter((g) => g > 0.02)
  const colFromText = (gaps.length ? Math.min(...gaps) : T.col / 595.2) * P // points
  const slots: ReviewFormLayout['slots'] = {}
  let vectorMatchedCols = 0

  for (const { box, item: head } of row) {
    const colBounds = findColumnBounds(pageVec, head.cx, head.y - 0.02, head.y + 0.22)
    const col = colBounds ? (colBounds.xRight - colBounds.xLeft) * P : colFromText
    const boxCenterPt = colBounds ? ((colBounds.xLeft + colBounds.xRight) / 2) * P : head.cx * P
    const sx = col / T.col

    const slashes = items
      .filter((i) => i.page === page && i.str.trim() === '/' && Math.abs(i.cx * P - boxCenterPt) < col / 2 && i.y > head.y + 0.01 && i.y - head.y < 0.25)
      .sort((a, b) => a.y - b.y || a.cx - b.cx)
    const line = slashes.filter((i) => Math.abs(i.y - (slashes[0]?.y ?? 0)) < 0.004).slice(0, 2).sort((a, b) => a.cx - b.cx)
    const headY = head.y * H
    const headHPt = Math.max(head.h * H, 8)
    const dateY = line.length ? line[0].y * H : headY + T.rows * sx
    const slashTopPt = line.length ? dateY - Math.max(line[0].h * H, 9) * 0.85 : null

    const cellBounds = colBounds
      ? findCellVerticalBounds(pageVec, colBounds.xLeft, colBounds.xRight, head.y, Math.min(0.99, (dateY + 24) / H))
      : null

    // Vertical safe corridor: below the heading (or its divider line) and above "/ /" (or bottom border),
    // keeping balanced clearance from both the title above and "/ /" below.
    const safeTopPt = cellBounds?.hasHeaderDivider
      ? cellBounds.yTop * H + 2
      : headY + headHPt * 0.45

    let qr: number
    let qrTop: number
    if (colBounds && cellBounds) {
      vectorMatchedCols++
      const safeBottomPt = slashTopPt !== null
        ? Math.min(cellBounds.yBottom * H - 2, slashTopPt - 2)
        : cellBounds.yBottom * H - 2
      const availH = Math.max(20, safeBottomPt - safeTopPt)
      const cellW = col
      qr = Math.min(T.qr * Math.max(sx, 0.7), cellW * 0.82, availH * 0.84)
      qrTop = safeTopPt + (availH - qr) / 2
    } else {
      const sy = Math.max(0.35, (dateY - headY) / T.rows)
      const safeBottomPt = slashTopPt !== null ? slashTopPt - 2 : dateY - 4
      const availH = Math.max(18, safeBottomPt - safeTopPt)
      const maxQrByWidth = Math.max(18, col * 0.82)
      qr = Math.min(T.qr * Math.min(sx, sy), maxQrByWidth, availH * 0.84)
      qrTop = safeTopPt + (availH - qr) / 2
    }

    slots[box] = {
      page,
      x: Math.min(Math.max((boxCenterPt - qr / 2) / P, 0), 1 - qr / P),
      y: Math.min(Math.max(qrTop / H, 0), 1 - qr / H),
      w: qr / P,
      h: qr / H,
      date: null,
    }
  }

  const matched = vectorMatchedCols >= Math.min(2, row.length)
  return {
    slots,
    dateSlashes: null,
    confidence: matched ? 'high' : 'low',
    reason: matched ? 'matched_vector_table' : 'table_lines_not_found',
  }
}

export async function detectReviewFormLayoutWithDetails(filePath: string): Promise<{
  layout: ReviewFormLayout | null
  confidence: DetectionConfidence
  reason: DetectionReason
}> {
  const { items, vectors } = await readPageGeometry(filePath)
  if (!items.length) return { layout: null, confidence: 'low', reason: 'scanned_no_text' }
  const layout = reviewFormLayout(items, vectors)
  if (!layout) return { layout: null, confidence: 'low', reason: 'headings_not_found' }
  return { layout, confidence: layout.confidence, reason: layout.reason }
}

/** Measures the Form Review's boxes on the stored file. */
export async function detectReviewFormLayout(filePath: string): Promise<ReviewFormLayout | null> {
  return (await detectReviewFormLayoutWithDetails(filePath)).layout
}

/** One piece of text of the PDF, placed like a Heading (displayed-page fractions). */
export type TextItem = { str: string; page: number; pageW: number; pageH: number; cx: number; y: number; h: number; w?: number }

/** The cell under a signature box where the signer's initials are printed. */
export type InitialsCell = { key: string; page: number; pageW: number; pageH: number; cx: number; baseline: number; h: number; column: number }

const TEMPLATE_INITIALS_DROP = 73

export function initialsCells(items: TextItem[], headings: Heading[]): InitialsCell[] {
  const { row, column } = signatureRow(headings)
  const found = row.map((heading) => {
    let best: { item: TextItem; distance: number } | null = null
    for (const item of items) {
      const text = item.str.trim()
      if (!/^[A-Z][A-Z0-9]{1,3}$/.test(text) || signatureKey(text)) continue
      if (Math.abs(item.cx - heading.cx) > column * 0.45) continue
      const distance = item.page === heading.page && item.y > heading.y + 0.02 && item.y - heading.y < 0.3 ? item.y - heading.y
        : item.page === heading.page + 1 && item.y < 0.25 ? 1 + item.y
          : null
      if (distance !== null && (!best || distance < best.distance)) best = { item, distance }
    }
    return { heading, item: best ? best.item : null }
  })
  const sample = found.find((f) => f.item)
  return found.flatMap(({ heading, item }): InitialsCell[] => {
    if (item) return [{ key: heading.key, page: item.page, pageW: item.pageW, pageH: item.pageH, cx: heading.cx, baseline: item.y, h: item.h, column }]
    if (sample?.item) {
      const s = sample.item
      return [{ key: heading.key, page: heading.page + (s.page - sample.heading.page), pageW: s.pageW, pageH: s.pageH, cx: heading.cx, baseline: s.y, h: s.h, column }]
    }
    const baseline = heading.y + TEMPLATE_INITIALS_DROP / heading.pageH
    return baseline < 0.975 ? [{ key: heading.key, page: heading.page, pageW: heading.pageW, pageH: heading.pageH, cx: heading.cx, baseline, h: heading.h, column }] : []
  })
}

async function readPageGeometry(filePath: string): Promise<{ items: TextItem[]; vectors: VectorSegments[]; pages: { page: number; pageW: number; pageH: number }[] }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(await readFile(path.join(STORAGE_ROOT, filePath)))
  const doc = await pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise
  try {
    const items: TextItem[] = []
    const vectors: VectorSegments[] = []
    const pages: { page: number; pageW: number; pageH: number }[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const viewport = page.getViewport({ scale: 1 })
      pages.push({ page: n - 1, pageW: viewport.width, pageH: viewport.height })
      const content = await page.getTextContent()
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5])
        items.push({ str: item.str, page: n - 1, pageW: viewport.width, pageH: viewport.height, cx: (x + item.width / 2) / viewport.width, y: y / viewport.height, h: item.height / viewport.height, w: item.width / viewport.width })
      }
      const opList = await page.getOperatorList().catch(() => null)
      if (opList) {
        vectors.push(extractVectorSegments(opList, n - 1, viewport.transform, viewport.width, viewport.height, pdfjs.OPS))
      }
    }
    return { items, vectors, pages }
  } finally {
    await doc.destroy().catch(() => {})
  }
}

async function readText(filePath: string): Promise<TextItem[]> {
  return (await readPageGeometry(filePath)).items
}

const headingsOf = (items: TextItem[]): Heading[] =>
  items.flatMap((item) => { const key = signatureKey(item.str); return key ? [{ key, page: item.page, pageW: item.pageW, pageH: item.pageH, cx: item.cx, y: item.y, h: item.h }] : [] })

// ─── "Eff. Date" in the document header ───

export type EffDateCell = { page: number; cx: number; baseline: number; h: number; width: number }

const EFF_DATE_LABEL = /^eff(ective)?\.?\s*date\s*:?$/i

export function effDateCells(items: TextItem[]): EffDateCell[] {
  const cells: EffDateCell[] = []
  for (const label of items.filter((item) => EFF_DATE_LABEL.test(item.str.trim()))) {
    const right = label.cx + (label.w ?? 0) / 2
    const sameRow = (item: TextItem, ref: TextItem) => item.page === ref.page && Math.abs(item.y - ref.y) < Math.max(ref.h * 0.6, 0.006)
    if (items.some((item) => item !== label && sameRow(item, label) && item.cx > right && item.cx - right < 0.35 && item.str.trim().replace(/:/g, ''))) continue
    const siblings = items.filter((item) => item !== label && item.page === label.page && Math.abs(item.cx - label.cx) < 0.05 && label.y - item.y > 0.005 && label.y - item.y < 0.12)
    const values = siblings.flatMap((sibling) => items.filter((item) => item !== sibling && sameRow(item, sibling) && item.cx > sibling.cx + (sibling.w ?? 0) / 2 && item.str.trim().replace(/:/g, '')).map((item) => item.cx))
    const sorted = values.sort((a, b) => a - b)
    const cx = sorted.length ? sorted[Math.floor(sorted.length / 2)] : Math.min(right + 0.07, 0.95)
    const width = Math.max(0.06, Math.min(2 * (cx - right) - 0.01, 2 * (0.985 - cx)))
    cells.push({ page: label.page, cx, baseline: label.y, h: label.h, width })
  }
  return cells
}

export async function detectEffDateCells(filePath: string): Promise<EffDateCell[]> {
  return effDateCells(await readText(filePath))
}

// ─── Default spot ───

const DEFAULT_QR = 44 // points
const DEFAULT_GAP = 8
const DEFAULT_MARGIN = { right: 28, bottom: 22 }

export function defaultSlots(codes: string[], page: number, pageW: number, pageH: number): SignatureSlot[] {
  return codes.map((code, i) => {
    const fromRight = codes.length - 1 - i
    const left = pageW - DEFAULT_MARGIN.right - DEFAULT_QR - fromRight * (DEFAULT_QR + DEFAULT_GAP)
    const top = pageH - DEFAULT_MARGIN.bottom - DEFAULT_QR
    return {
      role_code: code, page,
      x: Math.max(left, 0) / pageW, y: top / pageH, w: DEFAULT_QR / pageW, h: DEFAULT_QR / pageH,
      date: null,
    }
  })
}

export async function detectDefaultSlots(filePath: string, codes: string[]): Promise<SignatureSlot[]> {
  if (!codes.length) return []
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(await readFile(path.join(STORAGE_ROOT, filePath)))
  const doc = await pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise
  try {
    const last = await doc.getPage(doc.numPages)
    const viewport = last.getViewport({ scale: 1 })
    return defaultSlots(codes, doc.numPages - 1, viewport.width, viewport.height)
  } finally {
    await doc.destroy().catch(() => {})
  }
}

const ROLE_KEYWORDS: Record<string, string[]> = {
  SSA: ['SYSTEMSECURITYADMIN'],
  IAA: ['INFORMATIONASSETSADMIN', 'INFORMATIONASSETADMIN'],
  PJU: ['PENANGGUNGJAWABUMUM', 'PRESIDENDIRECTOR', 'PRESIDENTDIRECTOR'],
}

const compactText = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
const sameTextLine = (a: TextItem, b: TextItem) => Math.abs(a.y - b.y) < Math.max(a.h, b.h, 0.008) * 0.9

// Group adjacent text items on the same baseline into phrases so split words
// ("Tanda" + "Tangan", "System Security" + "Administrator") match reliably.
function groupLinePhrases(items: TextItem[], page: number) {
  const onPage = items
    .filter((i) => i.page === page && i.str.trim())
    .map((i) => {
      const w = i.w ?? Math.max(0.005, i.str.length * 0.004)
      return { str: i.str.trim(), x: i.cx - w / 2, y: i.y, w, h: Math.max(i.h, 0.008), cx: i.cx, cy: i.y, pageW: i.pageW, pageH: i.pageH }
    })
    .sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.h, b.h) * 0.55 ? a.x - b.x : a.y - b.y))

  const phrases: (typeof onPage[number] & { compact: string })[] = []
  for (const r of onPage) {
    const last = phrases[phrases.length - 1]
    const gap = last ? r.x - (last.x + last.w) : Infinity
    if (last && Math.abs(r.y - last.y) < Math.min(last.h, r.h) * 0.55 && gap < Math.max(last.h, r.h) * 1.4 && gap > -last.h) {
      const joined = gap > r.h * 0.15 ? `${last.str} ${r.str}` : `${last.str}${r.str}`
      last.str = joined
      last.compact = compactText(joined)
      last.w = Math.max(last.w, r.x + r.w - last.x)
      last.cx = last.x + last.w / 2
      last.h = Math.max(last.h, r.h)
    } else {
      phrases.push({ ...r, compact: compactText(r.str) })
    }
  }
  return phrases
}

/**
 * Detects slots in a "Unit Kerja | NAMA | Tanda Tangan | TANGGAL" table
 * (used by many Prosedur ISMS documents), refined by vector borders if present.
 */
export function detectNamedTableSlots(
  items: TextItem[],
  roles: { code: string; title: string }[],
  vectors?: VectorSegments[],
): { slots: SignatureSlot[]; matchedVectors: boolean } {
  const slots: SignatureSlot[] = []
  let matchedVectors = false
  const pages = [...new Set(items.map((i) => i.page))].sort((a, b) => a - b)

  for (const page of pages) {
    const phrases = groupLinePhrases(items, page)
    if (!phrases.length) continue
    const { pageW, pageH } = phrases[0]
    const pageRatio = pageH / pageW
    const pageVec = vectors?.find((v) => v.page === page)

    for (const tt of phrases.filter((p) => p.compact === 'TANDATANGAN' || p.compact === 'SIGNATURE')) {
      const row = phrases.filter((p) => p !== tt && Math.abs(p.cy - tt.cy) < Math.max(p.h, tt.h) * 0.9)
      const nama = row.filter((p) => p.cx < tt.cx && /^(NAMA|NAME)$/.test(p.compact)).sort((a, b) => b.cx - a.cx)[0]
      const tgl = row.filter((p) => p.cx > tt.cx && /^(TANGGAL|DATE)$/.test(p.compact)).sort((a, b) => a.cx - b.cx)[0]

      const ttVec = findColumnBounds(pageVec, tt.cx, tt.cy - 0.02, tt.cy + 0.25)
      const tglVec = tgl ? findColumnBounds(pageVec, tgl.cx, tgl.cy - 0.02, tgl.cy + 0.25) : null
      if (ttVec) matchedVectors = true

      const colLeft = ttVec ? ttVec.xLeft : nama ? (nama.cx + tt.cx) / 2 : tt.x - tt.w * 0.6
      const colRight = ttVec ? ttVec.xRight : tgl ? (tt.cx + tgl.cx) / 2 : tt.x + tt.w * 1.6

      const below = phrases.filter((p) => p.cy > tt.cy + tt.h && p.cx < colLeft)
      const hits: { role: { code: string; title: string }; p: typeof phrases[number] }[] = []
      for (const role of roles) {
        if (slots.some((s) => s.role_code === role.code && s.page === page)) continue
        const keys = [...(ROLE_KEYWORDS[role.code] ?? []), compactText(role.title).slice(0, 18), compactText(role.code)].filter(Boolean)
        const p = below.filter((q) => keys.some((k) => k.length >= 2 && q.compact.includes(k))).sort((a, b) => a.cy - b.cy)[0]
        if (p) hits.push({ role, p })
      }
      if (!hits.length) continue

      const ys = hits.map((h) => h.p.cy).sort((a, b) => a - b)
      const gaps = ys.slice(1).map((y, i) => y - ys[i]).filter((g) => g > 0.004)
      const rowH = gaps.length ? Math.min(...gaps) : Math.max((ys[0] - tt.cy) * 0.9, 0.035)
      const colW = colRight - colLeft

      for (const { role, p } of hits) {
        const nameMatch = nama && phrases
          .filter((q) => Math.abs(q.cx - nama.cx) < colW * 0.7 && Math.abs(q.cy - p.cy) < rowH * 0.6 && q.cy > tt.cy + tt.h)
          .sort((a, b) => Math.abs(a.cy - p.cy) - Math.abs(b.cy - p.cy))[0]
        const cy = nameMatch ? nameMatch.cy : p.cy

        // Refine row top/bottom from vector hLines if available
        const coveringH = pageVec?.hLines
          .filter((h) => h.x1 <= colRight && h.x2 >= colLeft && h.x2 - h.x1 >= colW * 0.5)
          .map((h) => h.y)
          .sort((a, b) => a - b) ?? []
        const topLine = coveringH.filter((y) => y < cy && cy - y < rowH * 0.85).pop()
        const bottomLine = coveringH.find((y) => y > cy && y - cy < rowH * 0.85)
        if (topLine !== undefined && bottomLine !== undefined) matchedVectors = true

        const cellTop = topLine ?? Math.max(0, cy - rowH * 0.43)
        const cellBottom = bottomLine ?? Math.min(1, cy + rowH * 0.43)
        const cellH = Math.max(0.015, cellBottom - cellTop)

        const rawQr = { x: colLeft + colW * 0.05, y: cellTop + cellH * 0.05, w: colW * 0.9, h: cellH * 0.9 }
        const qr = normalizeSquareBox(rawQr, pageRatio)
        slots.push({ role_code: role.code, page, ...qr, date: null })
      }
    }
  }
  return { slots, matchedVectors }
}

export async function detectSignatureSlotsWithDetails(
  filePath: string,
  roles: { code: string; title: string }[],
): Promise<{ slots: SignatureSlot[]; confidence: DetectionConfidence; reason: DetectionReason }> {
  const { items, vectors } = await readPageGeometry(filePath)
  if (!items.length) return { slots: [], confidence: 'low', reason: 'scanned_no_text' }

  // 1) Try boxed headings ("PREPARED | CHECKED | APPROVED …") by role title
  const headings = headingsOf(items)
  let slots = headings.length ? slotsFromHeadings(headings, roles, vectors) : []
  if (slots.length) {
    const { row } = signatureRow(headings)
    const matchedVectors = row.some((h) => {
      const pv = vectors.find((v) => v.page === h.page)
      const cb = findColumnBounds(pv, h.cx, h.y - 0.02, h.y + 0.16)
      return !!(cb && findCellVerticalBounds(pv, cb.xLeft, cb.xRight, h.y, Math.min(0.985, h.y + 0.2)))
    })
    return {
      slots,
      confidence: matchedVectors ? 'high' : 'low',
      reason: matchedVectors ? 'matched_vector_table' : 'table_lines_not_found',
    }
  }

  // 2) Try "Approval | Checked | Prepared" layout mapped by role code/title (e.g. SSA/IAA on boxed Prosedur PDF)
  const reviewLayout = reviewFormLayout(items, vectors)
  if (reviewLayout) {
    const boxes = reviewBoxesForRoles(roles)
    const mapped = roles.flatMap((role, i) => {
      const spot = boxes[i] ? reviewLayout.slots[boxes[i]!] : undefined
      return spot ? [{ ...spot, role_code: role.code }] : []
    })
    if (mapped.length) {
      return {
        slots: mapped,
        confidence: reviewLayout.confidence,
        reason: reviewLayout.reason,
      }
    }
  }

  // 3) Try "Unit Kerja | NAMA | Tanda Tangan | TANGGAL" table
  const named = detectNamedTableSlots(items, roles, vectors)
  if (named.slots.length) {
    return {
      slots: named.slots,
      confidence: named.matchedVectors ? 'high' : 'low',
      reason: named.matchedVectors ? 'matched_vector_table' : 'table_lines_not_found',
    }
  }

  return { slots: [], confidence: 'low', reason: 'headings_not_found' }
}

/** Reads the stored PDF and returns a QR spot for each position whose box heading is found in it. */
export async function detectSignatureSlots(filePath: string, roles: { code: string; title: string }[]): Promise<SignatureSlot[]> {
  return (await detectSignatureSlotsWithDetails(filePath, roles)).slots
}

export async function detectInitials<T extends { title: string }>(filePath: string, roles: T[], initialsOf: (role: T) => string): Promise<(InitialsCell & { text: string | null })[]> {
  const items = await readText(filePath)
  const headings = headingsOf(items)
  const { row } = signatureRow(headings)
  return initialsCells(items, headings).map((cell) => {
    const heading = row.find((h) => h.key === cell.key)
    const role = heading ? roleForHeading(heading, row, roles) : null
    return { ...cell, text: role ? initialsOf(role) || null : null }
  })
}

export type SuggestedDateMap = Record<string, { x: number; y: number; w: number; h: number }>

/**
 * Computes compact, non-overlapping default `TGL` box coordinates for existing
 * slots (used when the admin enables "Tanggal approve" in the slot editor).
 * Uses a separate TANGGAL column when the QR lies in a "Tanda Tangan" column,
 * otherwise places a compact 1-line horizontal box directly below the QR
 * (prioritizing a `/ /` row inside the cell's vertical column bounds).
 */
export function suggestDateBoxesFromGeometry(
  items: TextItem[],
  vectors: VectorSegments[],
  slots: { role_code: string; page: number; x: number; y: number; w: number; h: number }[],
): SuggestedDateMap {
  const result: SuggestedDateMap = {}
  const pages = [...new Set(slots.map((s) => s.page))]

  for (const page of pages) {
    const phrases = groupLinePhrases(items, page)
    const pageVec = vectors.find((v) => v.page === page)
    const pageW = phrases[0]?.pageW ?? pageVec?.pageW ?? 595.2
    const pageH = phrases[0]?.pageH ?? pageVec?.pageH ?? 841.68
    const pageRatio = pageH / pageW

    // Separate TANGGAL column in "Unit Kerja | NAMA | Tanda Tangan | TANGGAL" tables
    const dateCols: { ttLeft: number; ttRight: number; tglLeft: number; tglRight: number }[] = []
    for (const tt of phrases.filter((p) => p.compact === 'TANDATANGAN' || p.compact === 'SIGNATURE')) {
      const row = phrases.filter((p) => p !== tt && Math.abs(p.cy - tt.cy) < Math.max(p.h, tt.h) * 0.9)
      const tgl = row.filter((p) => p.cx > tt.cx && /^(TANGGAL|DATE)$/.test(p.compact)).sort((a, b) => a.cx - b.cx)[0]
      if (!tgl) continue
      const ttVec = findColumnBounds(pageVec, tt.cx, tt.cy - 0.02, tt.cy + 0.25)
      const tglVec = findColumnBounds(pageVec, tgl.cx, tgl.cy - 0.02, tgl.cy + 0.25)
      const ttLeft = ttVec ? ttVec.xLeft : tt.x - tt.w * 0.8
      const ttRight = ttVec ? ttVec.xRight : (tt.cx + tgl.cx) / 2
      const tglLeft = tglVec ? tglVec.xLeft : (tt.cx + tgl.cx) / 2
      const tglRight = tglVec ? tglVec.xRight : Math.min(1, tgl.cx + (tgl.cx - tglLeft))
      dateCols.push({ ttLeft, ttRight, tglLeft, tglRight })
    }

    const pageSlashes = items.filter((i) => i.page === page && i.str.trim() === '/')

    for (const slot of slots.filter((s) => s.page === page)) {
      const slotCx = slot.x + slot.w / 2
      const slotBottom = slot.y + slot.h

      const matchingDateCol = dateCols.find((dc) => slotCx >= dc.ttLeft && slotCx <= dc.ttRight && slot.x + slot.w <= dc.tglLeft + 0.01)
      if (matchingDateCol) {
        const colW = matchingDateCol.tglRight - matchingDateCol.tglLeft
        const pad = colW * 0.06
        const h = Math.min(slot.h, Math.max(0.015, 16 / pageH))
        result[`${slot.role_code}@${page}`] = {
          x: matchingDateCol.tglLeft + pad,
          y: slot.y + (slot.h - h) / 2,
          w: Math.max(0.02, colW - 2 * pad),
          h,
        }
        continue
      }

      const colBounds = findColumnBounds(pageVec, slotCx, Math.max(0, slot.y - 0.14), Math.min(1, slotBottom + 0.14))
      const minX = colBounds ? colBounds.xLeft : slotCx - Math.max(slot.w * 0.75, 0.06)
      const maxX = colBounds ? colBounds.xRight : slotCx + Math.max(slot.w * 0.75, 0.06)

      // Detect "/ /" row inside the same column directly below this QR
      const slashesBelow = pageSlashes
        .filter((sl) => sl.cx >= minX && sl.cx <= maxX && sl.y > slotBottom - 0.005 && sl.y - slotBottom < 0.14)
        .sort((a, b) => a.y - b.y || a.cx - b.cx)
      const slashLine = slashesBelow.length >= 2
        ? slashesBelow.filter((sl) => Math.abs(sl.y - slashesBelow[0].y) < 0.006)
        : []
      const slashY = slashLine.length >= 2 ? slashLine[0].y : null

      // Bottom horizontal line of the signature cell below the QR
      let bottomLimit: number | null = null
      if (pageVec) {
        const span = maxX - minX
        const cx = (minX + maxX) / 2
        const lowerH = pageVec.hLines
          .filter((h) => h.y > slotBottom + 0.002 && h.y < slotBottom + 0.18 && h.x1 <= cx + span * 0.25 && h.x2 >= cx - span * 0.25 && h.x2 - h.x1 >= span * 0.45)
          .sort((a, b) => a.y - b.y)[0]
        if (lowerH) bottomLimit = lowerH.y
      }

      result[`${slot.role_code}@${page}`] = defaultDateBoxBelow(slot, {
        pageRatio,
        slashY,
        colLeft: colBounds?.xLeft ?? null,
        colRight: colBounds?.xRight ?? null,
        bottomLimit,
      })
    }
  }
  return result
}

export async function detectSuggestedDateBoxes(
  filePath: string,
  slots: { role_code: string; page: number; x: number; y: number; w: number; h: number }[],
): Promise<SuggestedDateMap> {
  if (!slots.length) return {}
  try {
    const { items, vectors } = await readPageGeometry(filePath)
    return suggestDateBoxesFromGeometry(items, vectors, slots)
  } catch {
    return {}
  }
}
