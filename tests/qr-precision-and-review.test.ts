import { describe, expect, it, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib'

vi.mock('server-only', () => ({}))

import {
  computeQrDrawLayout,
  defaultDateBoxBelow,
  formatSlotConfidenceReason,
  normalizeSquareBox,
  qrAnchorInDisplayedSpace,
  resizeSquareSlot,
  slashPositionsFitBox,
} from '@/lib/qr-slot-geometry'
import {
  detectNamedTableSlots,
  detectReviewFormLayoutWithDetails,
  detectSignatureSlotsWithDetails,
  detectSuggestedDateBoxes,
  extractVectorSegments,
  reviewFormLayout,
  slotsFromHeadings,
  type Heading,
  type TextItem,
  type VectorSegments,
} from '@/lib/auto-slots'
import { reviewBoxesForRoles } from '@/lib/review-form'
import { buildReviewFormPdf, buildReviewFormPdfWithSlots, layoutDetail, reviewSlotsForColumns } from '@/lib/review-form-pdf'
import { buildProcedureSignedPdf } from '@/lib/procedure-esign-pdf'
import { STORAGE_ROOT } from '@/lib/storage'

describe('QR square 1:1 geometry & narrow/landscape clamping', () => {
  it('keeps physical 1:1 square aspect ratio across portrait A4, landscape Letter, and landscape A3', () => {
    const ratios = [
      { name: 'A4 portrait', w: 595.28, h: 841.89 },
      { name: 'Letter landscape', w: 792, h: 612 },
      { name: 'A3 landscape', w: 1190.55, h: 841.89 },
    ]
    for (const page of ratios) {
      const ratio = page.h / page.w
      const orig = { x: 0.7, y: 0.75, w: 0.08, h: 0.08 / ratio }
      const resized = resizeSquareSlot(orig, 0.05, 0.12, ratio)
      expect(resized.w * page.w).toBeCloseTo(resized.h * page.h, 5)
      expect(orig.x + resized.w).toBeLessThanOrEqual(1 + 1e-9)
      expect(orig.y + resized.h).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it('normalizes rectangular cells into centered 1:1 squares', () => {
    const ratio = 841.89 / 1190.55 // A3 landscape
    const sq = normalizeSquareBox({ x: 0.2, y: 0.4, w: 0.18, h: 0.05 }, ratio)
    expect(sq.w * 1190.55).toBeCloseTo(sq.h * 841.89, 5)
    expect(sq.h).toBeCloseTo(0.05, 5)
    expect(sq.x).toBeGreaterThan(0.2)
    expect(sq.x + sq.w).toBeLessThan(0.38)
  })

  it('never overflows narrow or tiny boxes and centers plain QR without label space', () => {
    const narrow = computeQrDrawLayout(14, 42, true, false)
    expect(narrow.size).toBeLessThanOrEqual(14)
    expect(narrow.size).toBeCloseTo(14 * 0.90, 5)
    expect(narrow.labelH).toBe(0)
    expect(narrow.qrOffsetTop).toBeCloseTo((42 - narrow.size) / 2, 5)

    const tiny = computeQrDrawLayout(9, 9, true, false)
    expect(tiny.size).toBeLessThanOrEqual(9)
    expect(tiny.size).toBeGreaterThan(0)

    const roomy = computeQrDrawLayout(64, 68, true, false)
    expect(roomy.labelH).toBe(0)
    expect(roomy.size).toBeCloseTo(64 * 0.90, 5)
    expect(roomy.qrOffsetX).toBeCloseTo((64 - roomy.size) / 2, 5)
    expect(roomy.qrOffsetTop).toBeCloseTo((68 - roomy.size) / 2, 5)
  })

  it('validates slashPositionsFitBox before drawing template slashes', () => {
    expect(slashPositionsFitBox([23.1, 47.4], 74.5)).toBe(true)
    expect(slashPositionsFitBox([23.1, 47.4], 38)).toBe(false)
    expect(slashPositionsFitBox([4, 47.4], 74.5)).toBe(false)
    expect(slashPositionsFitBox(null, 74.5)).toBe(false)
  })
})

describe('Page rotation & landscape A3 stamping in procedure-esign-pdf', () => {
  it('computes upright bottom-left anchor in displayed space', () => {
    const layout = computeQrDrawLayout(80, 80, true, false)
    const anchor = qrAnchorInDisplayedSpace({ x: 0.5, y: 0.6, w: 0.1, h: 0.1 }, 800, 800, layout)
    expect(anchor.uBl).toBeGreaterThan(0.5)
    expect(anchor.vBl).toBeLessThan(0.7)
    expect(anchor.uCenter).toBeCloseTo(0.55, 5)
  })

  it('stamps square QRs on 90°, 180°, 270° rotated pages and landscape A3 narrow cells without errors', async () => {
    await fs.promises.mkdir(STORAGE_ROOT, { recursive: true })
    const tmpRel = `documents/__test_rotated_a3_${Date.now()}.pdf`
    const tmpAbs = path.join(STORAGE_ROOT, tmpRel)
    try {
      const src = await PDFDocument.create()
      const p0 = src.addPage([595.28, 841.89])
      p0.setRotation(degrees(90))
      const p1 = src.addPage([595.28, 841.89])
      p1.setRotation(degrees(180))
      const p2 = src.addPage([595.28, 841.89])
      p2.setRotation(degrees(270))
      src.addPage([1190.55, 841.89]) // A3 landscape upright
      await fs.promises.writeFile(tmpAbs, await src.save())

      const bytes = await buildProcedureSignedPdf({
        kindLabel: 'Prosedur ISMS',
        controlNo: 'ISMS-TEST-ROT',
        title: 'Test Rotasi & A3',
        revision: 1,
        effDate: '2026-12-29',
        filePath: tmpRel,
        status: 'approved',
        verifyBase: 'http://localhost:3009/isms-jai/verifikasi-pengesahan?code=',
        dateSlashes: [23.1, 47.4],
        steps: [
          {
            roleCode: 'IAA',
            roleTitle: 'Information Assets Administrator',
            name: 'Tester',
            status: 'approved',
            decidedAt: '2026-12-29T05:00:00.000Z',
            verificationCode: 'PRS-99-ABCDEF12',
            note: null,
          },
        ],
        slots: [
          { role_code: 'IAA', page: 0, x: 0.7, y: 0.7, w: 0.08, h: 0.11, date: { x: 0.8, y: 0.7, w: 0.12, h: 0.04 } },
          { role_code: 'IAA', page: 1, x: 0.7, y: 0.7, w: 0.08, h: 0.11, date: { x: 0.8, y: 0.7, w: 0.12, h: 0.04 } },
          { role_code: 'IAA', page: 2, x: 0.7, y: 0.7, w: 0.08, h: 0.11, date: { x: 0.8, y: 0.7, w: 0.12, h: 0.04 } },
          // Narrow cell on A3 landscape + narrow date box (must fall back gracefully)
          { role_code: 'IAA', page: 3, x: 0.85, y: 0.82, w: 0.015, h: 0.04, date: { x: 0.88, y: 0.82, w: 0.03, h: 0.02 } },
        ],
      })

      const out = await PDFDocument.load(bytes)
      expect(out.getPageCount()).toBe(4)
    } finally {
      await fs.promises.rm(tmpAbs, { force: true }).catch(() => {})
      void os.tmpdir()
    }
  })
})

describe('Form Review 2-column vs 3-column & multi-page detection', () => {
  it('detects 2-column (Approval | Prepared) layout cleanly', () => {
    const items: TextItem[] = [
      { str: 'Approval', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.65, y: 0.82, h: 0.012, w: 0.08 },
      { str: 'Prepared', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.82, y: 0.82, h: 0.012, w: 0.08 },
      { str: '/', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.63, y: 0.91, h: 0.012, w: 0.008 },
      { str: '/', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.67, y: 0.91, h: 0.012, w: 0.008 },
      { str: '/', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.8, y: 0.91, h: 0.012, w: 0.008 },
      { str: '/', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.84, y: 0.91, h: 0.012, w: 0.008 },
    ]
    const layout = reviewFormLayout(items)!
    expect(layout.slots.approval).toBeDefined()
    expect(layout.slots.prepared).toBeDefined()
    expect(layout.slots.checked).toBeUndefined()
    expect(layout.slots.approval!.page).toBe(0)
    expect(layout.slots.approval!.w * 595.2).toBeCloseTo(layout.slots.approval!.h * 841.68, 4)

    expect(
      reviewBoxesForRoles([
        { code: 'FR-PREP', title: 'Prepared' },
        { code: 'FR-APP', title: 'Approval' },
      ]),
    ).toEqual(['prepared', 'approval'])
  })

  it('prefers the real signature row on page 2 when stray words appear on page 1', () => {
    const items: TextItem[] = [
      // Stray word in body text on page 0
      { str: 'Approval', page: 0, pageW: 595.2, pageH: 841.68, cx: 0.3, y: 0.35, h: 0.012, w: 0.08 },
      // Real 3-column signature table pushed down to page 1 due to long revision details
      { str: 'Approval', page: 1, pageW: 595.2, pageH: 841.68, cx: 0.5622, y: 0.78, h: 0.012, w: 0.08 },
      { str: 'Checked', page: 1, pageW: 595.2, pageH: 841.68, cx: 0.701, y: 0.78, h: 0.012, w: 0.08 },
      { str: 'Prepared', page: 1, pageW: 595.2, pageH: 841.68, cx: 0.8399, y: 0.78, h: 0.012, w: 0.08 },
      { str: '/', page: 1, pageW: 595.2, pageH: 841.68, cx: 0.5439, y: 0.875, h: 0.012, w: 0.008 },
      { str: '/', page: 1, pageW: 595.2, pageH: 841.68, cx: 0.5846, y: 0.875, h: 0.012, w: 0.008 },
    ]
    const layout = reviewFormLayout(items)!
    expect(layout.slots.approval?.page).toBe(1)
    expect(layout.slots.checked?.page).toBe(1)
    expect(layout.slots.prepared?.page).toBe(1)
  })
})

describe('Form Review long detailRevisi overflow handling', () => {
  it('preserves line breaks and overflows gracefully onto attachment page without crashing on long tokens', async () => {
    const doc = await PDFDocument.create()
    const font = await doc.embedFont(StandardFonts.Helvetica)

    const short = layoutDetail(font, 'Baris pertama\nBaris kedua')
    expect(short.overflow).toBe(false)
    expect(short.lines).toEqual(['Baris pertama', 'Baris kedua'])

    const longUnbroken = `${'A'.repeat(280)}\n${Array.from({ length: 40 }, (_, i) => `Perubahan poin ${i + 1} pada prosedur kontrol akses`).join(' ')}`
    const over = layoutDetail(font, longUnbroken)
    expect(over.overflow).toBe(true)
    expect(over.lines.at(-1)).toContain('(lanjut di lampiran)')

    const pdfBytes = await buildReviewFormPdf({
      formNo: '099/ISMS/12/2026',
      reviewRequestedAt: '2026-12-29',
      revisionDoneAt: null,
      approvalDoneAt: null,
      effectiveAt: null,
      level: 3,
      docType: 'flow',
      docControlNo: 'P14-099',
      docTitle: 'Prosedur Uji Overflow Catatan Revisi Panjang',
      oldRevision: '02',
      reasonNew: false,
      reasonPeriodic: true,
      periodMonth: 12,
      periodYear: 2026,
      standardsChange: '',
      regulationChange: '',
      requestFrom: '',
      result: 'revisi',
      withdrawnFrom: null,
      detailRevisi: longUnbroken,
    })

    const parsed = await PDFDocument.load(pdfBytes)
    expect(parsed.getPageCount()).toBeGreaterThanOrEqual(2)
  })
})

describe('Vector table border extraction & confidence scoring (2-col, 3-col, low-confidence)', () => {
  it('extracts both stroked lines and thin filled border rectangles while ignoring clip paths', () => {
    const OPS = {
      save: 10, restore: 11, transform: 12, moveTo: 13, lineTo: 14, rectangle: 19,
      stroke: 20, fill: 22, eoFill: 23, clip: 30, constructPath: 91,
    }
    const opList = {
      fnArray: [
        OPS.constructPath, OPS.clip, // clip rect — must be ignored
        OPS.constructPath, OPS.eoFill, // thin vertical border (Excel/Word style)
        OPS.constructPath, OPS.eoFill, // thin horizontal border
        OPS.constructPath, OPS.stroke, // stroked outer box
      ],
      argsArray: [
        [[OPS.rectangle], [294, 57, 82, 20]], null,
        [[OPS.rectangle], [293, 56, 2, 100]], null,
        [[OPS.rectangle], [295, 156, 247, 2]], null,
        [[OPS.rectangle], [376, 56, 82, 100]], null,
      ],
    }
    // Identity viewport scaled for A4 top-left: y_disp = 841.68 - y_pdf
    const viewportTransform = [1, 0, 0, -1, 0, 841.68]
    const segs = extractVectorSegments(opList, 0, viewportTransform, 595.2, 841.68, OPS)

    expect(segs.rects).toHaveLength(1) // clip rect ignored; thin strips classified as lines
    expect(segs.vLines.length).toBeGreaterThanOrEqual(3) // 294 strip + 376 rect left + 458 rect right
    expect(segs.hLines.length).toBeGreaterThanOrEqual(3) // 156 strip + rect top + rect bottom
  })

  it('detects 2-column and 3-column vector boxes with high confidence and low confidence without borders', () => {
    const P = 595.2
    const H = 841.68
    const items3: TextItem[] = [
      { str: 'Approval', page: 0, pageW: P, pageH: H, cx: 0.5622, y: 0.8294, h: 0.012, w: 0.08 },
      { str: 'Checked', page: 0, pageW: P, pageH: H, cx: 0.701, y: 0.8294, h: 0.012, w: 0.08 },
      { str: 'Prepared', page: 0, pageW: P, pageH: H, cx: 0.8399, y: 0.8294, h: 0.012, w: 0.08 },
      { str: '/', page: 0, pageW: P, pageH: H, cx: 0.5439, y: 0.9244, h: 0.012, w: 0.008 },
      { str: '/', page: 0, pageW: P, pageH: H, cx: 0.5846, y: 0.9244, h: 0.012, w: 0.008 },
    ]
    const vec3: VectorSegments = {
      page: 0, pageW: P, pageH: H,
      vLines: [294.1, 376.6, 459.3, 541.9].map((x) => ({ x: x / P, y1: 0.813, y2: 0.935 })),
      hLines: [0.813, 0.844, 0.932].map((y) => ({ y, x1: 294.1 / P, x2: 541.9 / P })),
      rects: [],
    }
    const res3 = reviewFormLayout(items3, [vec3])!
    expect(res3.confidence).toBe('high')
    expect(res3.reason).toBe('matched_vector_table')
    expect(res3.slots.approval!.x).toBeGreaterThan(294.1 / P)
    expect(res3.slots.approval!.x + res3.slots.approval!.w).toBeLessThan(376.6 / P)

    // 2-column (Approval | Prepared) with vector borders
    const items2: TextItem[] = [
      { str: 'Approval', page: 0, pageW: P, pageH: H, cx: 0.65, y: 0.82, h: 0.012, w: 0.08 },
      { str: 'Prepared', page: 0, pageW: P, pageH: H, cx: 0.82, y: 0.82, h: 0.012, w: 0.08 },
    ]
    const vec2: VectorSegments = {
      page: 0, pageW: P, pageH: H,
      vLines: [0.565, 0.735, 0.905].map((x) => ({ x, y1: 0.80, y2: 0.94 })),
      hLines: [0.80, 0.835, 0.94].map((y) => ({ y, x1: 0.565, x2: 0.905 })),
      rects: [],
    }
    const res2 = reviewFormLayout(items2, [vec2])!
    expect(res2.confidence).toBe('high')
    expect(res2.reason).toBe('matched_vector_table')
    expect(res2.slots.approval).toBeDefined()
    expect(res2.slots.prepared).toBeDefined()
    expect(res2.slots.checked).toBeUndefined()

    // Without vector table borders -> low confidence with table_lines_not_found
    const noVec = reviewFormLayout(items2)!
    expect(noVec.confidence).toBe('low')
    expect(noVec.reason).toBe('table_lines_not_found')

    // Narrow A3 landscape boxed headings with vector borders via slotsFromHeadings
    const a3W = 1190.55
    const a3H = 841.89
    const a3Headings: Heading[] = [
      { key: 'APPROVED', page: 0, pageW: a3W, pageH: a3H, cx: 0.83, y: 0.84, h: 0.01 },
      { key: 'PREPARED', page: 0, pageW: a3W, pageH: a3H, cx: 0.88, y: 0.84, h: 0.01 },
    ]
    const a3Vec: VectorSegments = {
      page: 0, pageW: a3W, pageH: a3H,
      vLines: [0.805, 0.855, 0.905].map((x) => ({ x, y1: 0.82, y2: 0.94 })),
      hLines: [0.82, 0.855, 0.93].map((y) => ({ y, x1: 0.805, x2: 0.905 })),
      rects: [],
    }
    const a3Slots = slotsFromHeadings(
      a3Headings,
      [{ code: 'APP', title: 'Approved' }, { code: 'PREP', title: 'Prepared' }],
      [a3Vec],
    )
    expect(a3Slots).toHaveLength(2)
    expect(a3Slots[0].w * a3W).toBeCloseTo(a3Slots[0].h * a3H, 5)
    expect(a3Slots[0].x).toBeGreaterThan(0.805)
    expect(a3Slots[0].x + a3Slots[0].w).toBeLessThan(0.855)
  })

  it('reports confidence=low for scanned PDFs without text and detects real drawn PDFs with high confidence', async () => {
    await fs.promises.mkdir(STORAGE_ROOT, { recursive: true })
    const scanRel = `documents/__test_scanned_${Date.now()}.pdf`
    const scanAbs = path.join(STORAGE_ROOT, scanRel)
    const vecRel = `documents/__test_vector_2col_${Date.now()}.pdf`
    const vecAbs = path.join(STORAGE_ROOT, vecRel)

    try {
      // 1) Scanned/blank PDF with zero text items
      const scanDoc = await PDFDocument.create()
      scanDoc.addPage([595.2, 841.68])
      await fs.promises.writeFile(scanAbs, await scanDoc.save())

      const scanReview = await detectReviewFormLayoutWithDetails(scanRel)
      expect(scanReview.layout).toBeNull()
      expect(scanReview.confidence).toBe('low')
      expect(scanReview.reason).toBe('scanned_no_text')

      const scanSlots = await detectSignatureSlotsWithDetails(scanRel, [{ code: 'APP', title: 'Approved' }])
      expect(scanSlots.slots).toEqual([])
      expect(scanSlots.confidence).toBe('low')
      expect(scanSlots.reason).toBe('scanned_no_text')

      // 2) Real digital 2-column PDF drawn with pdf-lib borders + text
      const vecDoc = await PDFDocument.create()
      const page = vecDoc.addPage([595.2, 841.68])
      const font = await vecDoc.embedFont(StandardFonts.HelveticaBold)
      page.drawRectangle({ x: 350, y: 60, width: 100, height: 100, borderWidth: 1 })
      page.drawRectangle({ x: 450, y: 60, width: 100, height: 100, borderWidth: 1 })
      page.drawLine({ start: { x: 350, y: 140 }, end: { x: 550, y: 140 }, thickness: 1 })
      page.drawText('Approval', { x: 378, y: 146, size: 9, font })
      page.drawText('Prepared', { x: 478, y: 146, size: 9, font })
      await fs.promises.writeFile(vecAbs, await vecDoc.save())

      const vecReview = await detectReviewFormLayoutWithDetails(vecRel)
      expect(vecReview.confidence).toBe('high')
      expect(vecReview.reason).toBe('matched_vector_table')
      expect(vecReview.layout?.slots.approval).toBeDefined()
      expect(vecReview.layout?.slots.prepared).toBeDefined()
      expect(vecReview.layout?.slots.checked).toBeUndefined()

      const vecBox = await detectSignatureSlotsWithDetails(vecRel, [
        { code: 'PREP', title: 'Prepared' },
        { code: 'APP', title: 'Approval' },
      ])
      expect(vecBox.confidence).toBe('high')
      expect(vecBox.reason).toBe('matched_vector_table')
      expect(vecBox.slots).toHaveLength(2)
    } finally {
      await fs.promises.rm(scanAbs, { force: true }).catch(() => {})
      await fs.promises.rm(vecAbs, { force: true }).catch(() => {})
    }
  })
})

describe('Direct coordinates returned by buildReviewFormPdfWithSlots', () => {
  it('returns exact 1:1 square coordinates for 2-column and 3-column generated forms', async () => {
    const baseInput = {
      formNo: '100/ISMS/12/2026',
      reviewRequestedAt: '2026-12-29',
      revisionDoneAt: null,
      approvalDoneAt: null,
      effectiveAt: null,
      level: 3 as const,
      docType: 'flow' as const,
      docControlNo: 'P14-100',
      docTitle: 'Prosedur Koordinat Langsung',
      oldRevision: '01',
      reasonNew: true,
      reasonPeriodic: false,
      periodMonth: null,
      periodYear: null,
      standardsChange: '',
      regulationChange: '',
      requestFrom: '',
      result: 'relevan' as const,
      withdrawnFrom: null,
      detailRevisi: 'Penyesuaian minor.',
    }

    const gen3 = await buildReviewFormPdfWithSlots(baseInput)
    expect(gen3.confidence).toBe('high')
    expect(gen3.reason).toBe('generated_template')
    expect(Object.keys(gen3.slots).sort()).toEqual(['approval', 'checked', 'prepared'])
    expect(gen3.slots.approval!.w * 595.2).toBeCloseTo(gen3.slots.approval!.h * 841.68, 4)
    expect(gen3.slots.approval!.date).toBeNull()
    expect(gen3.dateSlashes).toBeNull()
    // Centered on exact column borders (not heading text center) & balanced vertically
    expect((gen3.slots.approval!.x + gen3.slots.approval!.w / 2) * 595.2).toBeCloseTo((294.12 + 376.70) / 2, 1)
    expect((gen3.slots.checked!.x + gen3.slots.checked!.w / 2) * 595.2).toBeCloseTo((376.70 + 459.31) / 2, 1)
    expect((gen3.slots.prepared!.x + gen3.slots.prepared!.w / 2) * 595.2).toBeCloseTo((459.31 + 541.90) / 2, 1)

    // Real official template auto-detection matches the same column border centers and balanced vertical gap
    const tplSrc = path.join(process.cwd(), 'templates', 'isms-f-001-001-review.pdf')
    await fs.promises.mkdir(path.join(STORAGE_ROOT, 'documents'), { recursive: true })
    const tplRel = `documents/__test_review_tpl_${Date.now()}.pdf`
    const tplAbs = path.join(STORAGE_ROOT, tplRel)
    try {
      await fs.promises.copyFile(tplSrc, tplAbs)
      const detected = await detectReviewFormLayoutWithDetails(tplRel)
      expect(detected.confidence).toBe('high')
      expect(detected.reason).toBe('matched_vector_table')
      const sApp = detected.layout!.slots.approval!
      const sChk = detected.layout!.slots.checked!
      const sPrp = detected.layout!.slots.prepared!
      expect((sApp.x + sApp.w / 2) * 595.2).toBeCloseTo((294.12 + 376.70) / 2, 1)
      expect((sChk.x + sChk.w / 2) * 595.2).toBeCloseTo((376.70 + 459.31) / 2, 1)
      expect((sPrp.x + sPrp.w / 2) * 595.2).toBeCloseTo((459.31 + 541.90) / 2, 1)
      // Vertical top clearance (~700.6 bottom of "Approval") matches bottom clearance (~768.7 top of "/ /")
      const topGap = sChk.y * 841.68 - 700.6
      const bottomGap = 768.7 - (sChk.y + sChk.h) * 841.68
      expect(Math.abs(topGap - bottomGap)).toBeLessThan(2)
    } finally {
      await fs.promises.rm(tplAbs, { force: true }).catch(() => {})
    }

    const gen2 = await buildReviewFormPdfWithSlots(baseInput, { columns: ['prepared', 'approval'] })
    expect(Object.keys(gen2.slots).sort()).toEqual(['approval', 'prepared'])
    expect(gen2.slots.checked).toBeUndefined()
    expect(reviewSlotsForColumns(['prepared', 'approval']).checked).toBeUndefined()

    const parsed = await PDFDocument.load(gen2.bytes)
    expect(parsed.getPageCount()).toBe(1)
  })
})

describe('Prosedur ISMS (SSA/IAA) auto-placement regression for boxed & named tables', () => {
  it('places SSA & IAA into Approval/Checked/Prepared boxes and Unit Kerja/Tanda Tangan tables', async () => {
    await fs.promises.mkdir(STORAGE_ROOT, { recursive: true })
    const boxedRel = `documents/__test_proc_boxed_${Date.now()}.pdf`
    const boxedAbs = path.join(STORAGE_ROOT, boxedRel)

    try {
      // 1) Boxed template (like TEST-001) signed by SSA + IAA
      const doc = await PDFDocument.create()
      const page = doc.addPage([595.2, 841.68])
      const font = await doc.embedFont(StandardFonts.HelveticaBold)
      page.drawRectangle({ x: 294, y: 57, width: 82.5, height: 100, borderWidth: 1 })
      page.drawRectangle({ x: 376.5, y: 57, width: 82.5, height: 100, borderWidth: 1 })
      page.drawRectangle({ x: 459, y: 57, width: 82.5, height: 100, borderWidth: 1 })
      page.drawLine({ start: { x: 294, y: 138 }, end: { x: 541.5, y: 138 }, thickness: 1 })
      page.drawText('Approval', { x: 315, y: 144, size: 9, font })
      page.drawText('Checked', { x: 398, y: 144, size: 9, font })
      page.drawText('Prepared', { x: 480, y: 144, size: 9, font })
      page.drawText('IAA', { x: 328, y: 100, size: 8, font })
      page.drawText('SSA', { x: 410, y: 100, size: 8, font })
      await fs.promises.writeFile(boxedAbs, await doc.save())

      const procRoles = [
        { code: 'SSA', title: 'System Security Administrator' },
        { code: 'IAA', title: 'Information Assets Administrator' },
      ]
      const detected = await detectSignatureSlotsWithDetails(boxedRel, procRoles)
      expect(detected.confidence).toBe('high')
      expect(detected.reason).toBe('matched_vector_table')
      expect(detected.slots.map((s) => s.role_code)).toEqual(['SSA', 'IAA'])
      const ssaSlot = detected.slots.find((s) => s.role_code === 'SSA')!
      const iaaSlot = detected.slots.find((s) => s.role_code === 'IAA')!
      // SSA (Checked) is right of IAA (Approval)
      expect(ssaSlot.x).toBeGreaterThan(iaaSlot.x)

      // Stamp SSA approved QR and verify an XObject image was actually embedded in page 0
      const stamped = await buildProcedureSignedPdf({
        kindLabel: 'Prosedur ISMS',
        controlNo: 'TEST-001',
        title: 'Tes Prosedur QR',
        revision: 1,
        effDate: '2026-12-29',
        filePath: boxedRel,
        status: 'pending',
        verifyBase: 'http://localhost:3009/isms-jai/verifikasi-pengesahan?code=',
        steps: [
          {
            roleCode: 'SSA',
            roleTitle: 'System Security Administrator',
            name: 'Ika Yuni Setyo R.',
            status: 'approved',
            decidedAt: '2026-12-29T13:50:36.086Z',
            verificationCode: 'PRS-1-714D3B5A',
            note: null,
          },
          {
            roleCode: 'IAA',
            roleTitle: 'Information Assets Administrator',
            name: 'Teguh Sunjoyo',
            status: 'pending',
            decidedAt: null,
            verificationCode: null,
            note: null,
          },
        ],
        slots: detected.slots,
      })

      const outDoc = await PDFDocument.load(stamped)
      const xObjects = outDoc.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))
      expect(xObjects).toBeDefined()
    } finally {
      await fs.promises.rm(boxedAbs, { force: true }).catch(() => {})
    }

    // 2) Named table ("Unit Kerja | NAMA | Tanda Tangan | TANGGAL") with SSA & IAA
    const P = 595.2
    const H = 841.68
    const namedItems: TextItem[] = [
      { str: 'Unit Kerja', page: 0, pageW: P, pageH: H, cx: 0.18, y: 0.7, h: 0.012, w: 0.12 },
      { str: 'Nama', page: 0, pageW: P, pageH: H, cx: 0.42, y: 0.7, h: 0.012, w: 0.08 },
      { str: 'Tanda Tangan', page: 0, pageW: P, pageH: H, cx: 0.65, y: 0.7, h: 0.012, w: 0.12 },
      { str: 'Tanggal', page: 0, pageW: P, pageH: H, cx: 0.85, y: 0.7, h: 0.012, w: 0.08 },
      { str: 'System Security Administrator', page: 0, pageW: P, pageH: H, cx: 0.18, y: 0.76, h: 0.012, w: 0.2 },
      { str: 'Information Assets Administrator', page: 0, pageW: P, pageH: H, cx: 0.18, y: 0.83, h: 0.012, w: 0.2 },
    ]
    const namedVec: VectorSegments = {
      page: 0, pageW: P, pageH: H,
      vLines: [0.06, 0.31, 0.54, 0.76, 0.94].map((x) => ({ x, y1: 0.68, y2: 0.88 })),
      hLines: [0.68, 0.72, 0.795, 0.87].map((y) => ({ y, x1: 0.06, x2: 0.94 })),
      rects: [],
    }
    const named = detectNamedTableSlots(
      namedItems,
      [
        { code: 'SSA', title: 'System Security Administrator' },
        { code: 'IAA', title: 'Information Assets Administrator' },
      ],
      [namedVec],
    )
    expect(named.matchedVectors).toBe(true)
    expect(named.slots).toHaveLength(2)
    expect(named.slots[0].x).toBeGreaterThanOrEqual(0.54)
    expect(named.slots[0].x + named.slots[0].w).toBeLessThanOrEqual(0.76)
    expect(named.slots[0].date).toBeNull()
  })
})

describe('UX: friendly slot confidence messages & pre-approval QR preview', () => {
  it('maps raw internal confidence reasons to friendly Indonesian descriptions', () => {
    expect(formatSlotConfidenceReason('headings_not_found')).toBe('kotak tanda tangan tidak terdeteksi otomatis')
    expect(formatSlotConfidenceReason('scanned_no_text')).toBe('PDF berupa hasil scan tanpa teks')
    expect(formatSlotConfidenceReason('table_lines_not_found')).toBe('garis tabel tanda tangan tidak terdeteksi')
    expect(formatSlotConfidenceReason('fallback_corner')).toBe('posisi masih memakai perkiraan sudut halaman')
    expect(formatSlotConfidenceReason(null)).toBe('perlu verifikasi posisi manual')
  })

  it('stamps sample QR codes for PRATINJAU mode before any approver has signed', async () => {
    await fs.promises.mkdir(path.join(STORAGE_ROOT, 'documents'), { recursive: true })
    const pdfRel = `documents/__test_preview_${Date.now()}.pdf`
    const pdfAbs = path.join(STORAGE_ROOT, pdfRel)
    try {
      const doc = await PDFDocument.create()
      doc.addPage([595.28, 841.89])
      await fs.promises.writeFile(pdfAbs, await doc.save())

      const { detectDefaultSlots } = await import('@/lib/auto-slots')
      const defaultSlots = await detectDefaultSlots(pdfRel, ['SSA', 'IAA'])
      expect(defaultSlots).toHaveLength(2)

      const stamped = await buildProcedureSignedPdf({
        kindLabel: 'Prosedur ISMS',
        controlNo: 'TEST-002',
        title: 'Equipment Out',
        revision: 0,
        effDate: '2026-12-29',
        filePath: pdfRel,
        status: 'approved',
        verifyBase: 'https://isms.example/v',
        steps: [
          {
            roleCode: 'SSA',
            roleTitle: 'System Security Administrator',
            name: 'Ika Yuni',
            status: 'approved',
            decidedAt: new Date().toISOString(),
            verificationCode: 'PRATINJAU',
            note: null,
          },
          {
            roleCode: 'IAA',
            roleTitle: 'Information Assets Administrator',
            name: 'Teguh Sunjoyo',
            status: 'approved',
            decidedAt: new Date().toISOString(),
            verificationCode: 'PRATINJAU',
            note: null,
          },
        ],
        slots: defaultSlots,
      })

      const outDoc = await PDFDocument.load(stamped)
      const xObjects = outDoc.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))
      expect(xObjects).toBeDefined()

      // Plain QR only: neither 'PRATINJAU' / 'PRS-' verification codes nor dates appear in page text
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
      const parsed = await pdfjs.getDocument({ data: new Uint8Array(stamped), disableFontFace: true, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise
      try {
        const tc = await (await parsed.getPage(1)).getTextContent()
        const text = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ')
        expect(text).not.toContain('PRATINJAU')
        expect(text).not.toContain('PRS-')
      } finally {
        await parsed.destroy().catch(() => {})
      }
    } finally {
      await fs.promises.rm(pdfAbs, { force: true }).catch(() => {})
    }
  })

  it('never draws verification codes or overlapping dates inside QR boxes', async () => {
    await fs.promises.mkdir(path.join(STORAGE_ROOT, 'documents'), { recursive: true })
    const pdfRel = `documents/__test_plain_qr_${Date.now()}.pdf`
    const pdfAbs = path.join(STORAGE_ROOT, pdfRel)
    try {
      const doc = await PDFDocument.create()
      doc.addPage([595.28, 841.89])
      await fs.promises.writeFile(pdfAbs, await doc.save())

      const stamped = await buildProcedureSignedPdf({
        kindLabel: 'Prosedur ISMS',
        controlNo: 'TEST-003',
        title: 'Plain QR Test',
        revision: 0,
        effDate: '2026-12-29',
        filePath: pdfRel,
        status: 'pending',
        verifyBase: 'https://isms.example/v?code=',
        dateSlashes: [23.1, 47.4],
        steps: [
          {
            roleCode: 'SSA',
            roleTitle: 'System Security Administrator',
            name: 'Ika Yuni',
            status: 'approved',
            decidedAt: '2026-12-29T10:00:00.000Z',
            verificationCode: 'PRS-777-PLAINQR',
            note: null,
          },
        ],
        // Even if a legacy slot passes an overlapping date box inside the QR box, it must not print inside it
        slots: [
          {
            role_code: 'SSA',
            page: 0,
            x: 0.6,
            y: 0.7,
            w: 0.12,
            h: 0.1,
            date: { x: 0.61, y: 0.76, w: 0.1, h: 0.03 },
          },
        ],
      })

      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
      const parsed = await pdfjs.getDocument({ data: new Uint8Array(stamped), disableFontFace: true, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise
      try {
        const tc = await (await parsed.getPage(1)).getTextContent()
        const text = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ')
        expect(text).not.toContain('PRS-777-PLAINQR')
        expect(text).not.toContain('29')
        expect(text).not.toContain('Des')
      } finally {
        await parsed.destroy().catch(() => {})
      }
    } finally {
      await fs.promises.rm(pdfAbs, { force: true }).catch(() => {})
    }
  })

  it('places TGL as a compact horizontal box below QR (prioritizing / / row, never overflowing right)', async () => {
    // 1) Pure geometry helper keeps box compact horizontal & strictly below QR inside column bounds
    const qrSlot = { x: 0.657, y: 0.84, w: 0.09, h: 0.064 }
    const box = defaultDateBoxBelow(qrSlot, {
      pageRatio: 841.68 / 595.2,
      slashY: 0.9244,
      colLeft: 376.7 / 595.2,
      colRight: 459.31 / 595.2,
      bottomLimit: 783.34 / 841.68,
    })
    expect(box.y).toBeGreaterThanOrEqual(qrSlot.y + qrSlot.h)
    expect(box.x).toBeGreaterThan(376.7 / 595.2)
    expect(box.x + box.w).toBeLessThan(459.31 / 595.2)
    expect(box.y + box.h).toBeLessThan(783.34 / 841.68)
    expect(box.w * 595.2).toBeGreaterThan(box.h * 841.68 * 2.5) // compact horizontal shape

    // 2) Server suggestion & final PDF stamping on official Form Review template
    const tplSrc = path.join(process.cwd(), 'templates', 'isms-f-001-001-review.pdf')
    await fs.promises.mkdir(path.join(STORAGE_ROOT, 'documents'), { recursive: true })
    const tplRel = `documents/__test_tgl_below_${Date.now()}.pdf`
    const tplAbs = path.join(STORAGE_ROOT, tplRel)
    try {
      await fs.promises.copyFile(tplSrc, tplAbs)
      const detected = await detectSignatureSlotsWithDetails(tplRel, [
        { code: 'SSA', title: 'System Security Administrator' },
        { code: 'IAA', title: 'Information Assets Administrator' },
      ])
      expect(detected.slots).toHaveLength(2)

      const suggested = await detectSuggestedDateBoxes(tplRel, detected.slots)
      const iaaSlot = detected.slots.find((s) => s.role_code === 'IAA')!
      const ssaSlot = detected.slots.find((s) => s.role_code === 'SSA')!
      const iaaDate = suggested['IAA@0']
      const ssaDate = suggested['SSA@0']
      expect(iaaDate).toBeDefined()
      expect(ssaDate).toBeDefined()

      // Strictly inside their own columns, below QR, above bottom border, no horizontal overlap
      expect(iaaDate.x).toBeGreaterThan(294.12 / 595.2)
      expect(iaaDate.x + iaaDate.w).toBeLessThan(376.7 / 595.2)
      expect(ssaDate.x).toBeGreaterThan(376.7 / 595.2)
      expect(ssaDate.x + ssaDate.w).toBeLessThan(459.31 / 595.2)
      expect(iaaDate.y).toBeGreaterThan(iaaSlot.y + iaaSlot.h)
      expect(ssaDate.y).toBeGreaterThan(ssaSlot.y + ssaSlot.h)
      expect(ssaDate.y + ssaDate.h).toBeLessThan(783.34 / 841.68)

      // Stamp PDF with those below-QR date boxes and confirm decided date renders cleanly
      const stamped = await buildProcedureSignedPdf({
        kindLabel: 'Form Review Dokumen',
        controlNo: 'TEST-DATE',
        title: 'Form Review Date Below',
        revision: 0,
        effDate: '2026-12-30',
        filePath: tplRel,
        status: 'approved',
        verifyBase: 'https://isms.example/v?code=',
        steps: [
          { roleCode: 'SSA', roleTitle: 'System Security Administrator', name: 'Ika', status: 'approved', decidedAt: '2026-12-30T03:00:00.000Z', verificationCode: 'PRS-10-SSA', note: null },
          { roleCode: 'IAA', roleTitle: 'Information Assets Administrator', name: 'Teguh', status: 'approved', decidedAt: '2026-12-30T03:00:00.000Z', verificationCode: 'PRS-10-IAA', note: null },
        ],
        slots: [
          { ...ssaSlot, date: ssaDate },
          { ...iaaSlot, date: iaaDate },
        ],
      })

      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
      const parsed = await pdfjs.getDocument({ data: new Uint8Array(stamped), disableFontFace: true, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise
      try {
        const tc = await (await parsed.getPage(1)).getTextContent()
        const text = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ')
        expect(text).toContain('30 Des 2026')
        expect(text).not.toContain('PRS-10-')
      } finally {
        await parsed.destroy().catch(() => {})
      }
    } finally {
      await fs.promises.rm(tplAbs, { force: true }).catch(() => {})
    }
  })
})

