// app/api/prosedur-isms/[id]/slots/route.ts
//
// ISM Admin: where each approver's QR is stamped on this document's own
// signature column (or its attached Form Review when ?part=review).
// Coordinates are fractions (0–1) of the displayed page, top-left origin.
// Both the main document and its attached Form Review (?part=review) allow the
// ISM Admin to inspect, adjust, and preview every approver's QR placement at
// any time after upload (including before any approver has signed).

import { NextRequest, NextResponse } from 'next/server'
import { getIsmsAdminFromRequest } from '@/lib/auth'
import { query } from '@/lib/db'
import { logActivity } from '@/lib/activity-log'
import { approvalHeld, autoPlaceSlots, autoPlacesEveryQr, currentStepsFor, ensureApprovalSchema, listRoles, parseSlots, releaseIfPlaced, saveSlots, setSlotMeta, slotsFor } from '@/lib/procedure-approval'
import { detectReviewFormLayoutWithDetails, detectSignatureSlotsWithDetails, detectSuggestedDateBoxes } from '@/lib/auto-slots'
import { reviewBoxesForRoles } from '@/lib/review-form'
import { isDocKind } from '@/lib/document-kinds'

type Doc = {
  id: number
  kind: string
  control_no: string
  title: string
  revision: number
  file_path: string
  review_form_path: string | null
  approval_roles: string[]
  review_roles: string[]
}

const beforeSending = (doc: Doc) => isDocKind(doc.kind) && autoPlacesEveryQr(doc.kind)

// New slots default to plain QR without date (showDate = false) unless explicitly enabled.
function applyShowDateDefaultOff(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw
  return raw.map((item) => {
    if (!item || typeof item !== 'object') return item
    const s = item as Record<string, unknown>
    const showDate = s.showDate === true || (s.showDate !== false && !!s.date)
    return showDate ? s : { ...s, date: null, noQr: false }
  })
}

async function getDoc(id: string) {
  const result = await query<Doc>(
    'SELECT id, kind, control_no, title, revision, file_path, review_form_path, approval_roles, review_roles FROM procedure_documents WHERE id = $1',
    [id]
  )
  return result.rows[0] ?? null
}

async function resolveRoles(doc: Doc, roleCodes: string[]) {
  const catalog = await listRoles()
  const steps = (await currentStepsFor([doc.id])).get(doc.id) ?? []
  return roleCodes.map((code) => {
    const fromCatalog = catalog.find((r) => r.code === code)
    if (fromCatalog) return { code: fromCatalog.code, title: fromCatalog.title, person_name: fromCatalog.person_name }
    const fromStep = steps.find((s) => s.role_code === code)
    return { code, title: fromStep?.role_title ?? code, person_name: fromStep?.approver_name ?? '-' }
  })
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!getIsmsAdminFromRequest(request)) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ message: 'ID tidak valid.' }, { status: 400 })
  const part = request.nextUrl.searchParams.get('part') === 'review' ? 'review' : 'document'
  const detectOnly = request.nextUrl.searchParams.get('detect') === '1'

  try {
    await ensureApprovalSchema()
    const doc = await getDoc(id)
    if (!doc) return NextResponse.json({ message: 'Dokumen tidak ditemukan.' }, { status: 404 })

    if (part === 'review') {
      if (!doc.review_form_path) {
        return NextResponse.json({ message: 'Dokumen ini tidak memiliki Form Review.' }, { status: 404 })
      }
      const reviewRoleCodes = doc.review_roles.length ? doc.review_roles : doc.approval_roles
      const roles = await resolveRoles(doc, reviewRoleCodes)
      if (detectOnly) {
        const details = await detectReviewFormLayoutWithDetails(doc.review_form_path)
        const boxes = reviewBoxesForRoles(roles.map((r) => ({ code: r.code, title: r.title })))
        const detected = roles.flatMap((role, i) => {
          const spot = boxes[i] ? details.layout?.slots[boxes[i]!] : undefined
          return spot ? [{ ...spot, role_code: role.code, date: null }] : []
        })
        const suggestedDates = await detectSuggestedDateBoxes(doc.review_form_path, detected)
        return NextResponse.json({
          slots: detected,
          suggestedDates,
          hasText: details.reason !== 'scanned_no_text',
          confidence: details.confidence,
          reason: details.reason,
          part: 'review',
        })
      }
      let slots = await slotsFor(doc.id, doc.review_form_path)
      if (slots.length === 0 && reviewRoleCodes.length > 0) {
        await autoPlaceSlots(doc.id, 'review')
        slots = await slotsFor(doc.id, doc.review_form_path)
      }
      const suggestedDates = await detectSuggestedDateBoxes(doc.review_form_path, slots)
      return NextResponse.json({
        document: { id: doc.id, kind: doc.kind, control_no: doc.control_no, title: doc.title, revision: doc.revision, file_path: doc.review_form_path },
        roles,
        slots,
        suggestedDates,
        editableRoles: reviewRoleCodes,
        held: false,
        part: 'review',
      })
    }

    const roles = await resolveRoles(doc, doc.approval_roles)
    if (detectOnly) {
      const details = await detectSignatureSlotsWithDetails(doc.file_path, roles.map((r) => ({ code: r.code, title: r.title })))
      const detected = details.slots.map((s) => ({ ...s, date: null }))
      const suggestedDates = await detectSuggestedDateBoxes(doc.file_path, detected)
      return NextResponse.json({
        slots: detected,
        suggestedDates,
        hasText: details.reason !== 'scanned_no_text',
        confidence: details.confidence,
        reason: details.reason,
        part: 'document',
      })
    }
    const slots = await slotsFor(doc.id, doc.file_path)
    const suggestedDates = await detectSuggestedDateBoxes(doc.file_path, slots)
    return NextResponse.json({
      document: { id: doc.id, kind: doc.kind, control_no: doc.control_no, title: doc.title, revision: doc.revision, file_path: doc.file_path },
      roles,
      slots,
      suggestedDates,
      editableRoles: doc.approval_roles,
      held: await approvalHeld(doc.id),
      part: 'document',
    })
  } catch (error) {
    console.error('[prosedur-isms/slots/GET]', error)
    return NextResponse.json({ message: 'Gagal memuat posisi QR.' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = getIsmsAdminFromRequest(request)
  if (!session) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ message: 'ID tidak valid.' }, { status: 400 })
  try {
    await ensureApprovalSchema()
    const doc = await getDoc(id)
    if (!doc) return NextResponse.json({ message: 'Dokumen tidak ditemukan.' }, { status: 404 })

    const body = await request.json().catch(() => ({}))
    const part = request.nextUrl.searchParams.get('part') === 'review' || body.part === 'review' ? 'review' : 'document'

    if (part === 'review') {
      if (!doc.review_form_path) {
        return NextResponse.json({ message: 'Dokumen ini tidak memiliki Form Review.' }, { status: 404 })
      }
      const reviewRoleCodes = doc.review_roles.length ? doc.review_roles : doc.approval_roles
      const slots = parseSlots(applyShowDateDefaultOff(body.slots), reviewRoleCodes)
      await saveSlots(doc.id, doc.review_form_path, slots)
      await setSlotMeta(doc.id, 'review', 'high', 'manual_adjusted')
      await logActivity(session, 'update', 'procedure_document', doc.id, `Mengatur posisi QR tanda tangan Form Review "${doc.title}" (${slots.length} posisi)`)
      return NextResponse.json({
        slots: await slotsFor(doc.id, doc.review_form_path),
        editableRoles: reviewRoleCodes,
        sent: false,
        held: false,
        part: 'review',
      })
    }

    // Every position on the document may be arranged at any time by ISM Admin
    // (a held Working Standard goes out once every position is placed).
    const slots = parseSlots(applyShowDateDefaultOff(body.slots), doc.approval_roles)
    await saveSlots(doc.id, doc.file_path, slots)
    await setSlotMeta(doc.id, 'document', 'high', 'manual_adjusted')
    await logActivity(session, 'update', 'procedure_document', doc.id, `Mengatur posisi QR tanda tangan "${doc.title}" (${slots.length} posisi)`)
    const sent = beforeSending(doc) ? await releaseIfPlaced(doc.id) : false
    if (sent) await logActivity(session, 'update', 'procedure_document', doc.id, `Mengirim permintaan pengesahan "${doc.title}" ke approver pertama (posisi QR sudah diatur)`)
    return NextResponse.json({ slots: await slotsFor(doc.id, doc.file_path), editableRoles: doc.approval_roles, sent, held: await approvalHeld(doc.id), part: 'document' })
  } catch (error) {
    console.error('[prosedur-isms/slots/PUT]', error)
    return NextResponse.json({ message: 'Gagal menyimpan posisi QR.' }, { status: 500 })
  }
}
