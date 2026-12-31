// app/api/kiosk-options/route.ts
// Master options for Security guest registration dropdowns (PIC JAI & Tujuan Kunjungan).
// GET is allowed for Security / Admin ISMS; POST, PATCH, DELETE are strictly Admin ISMS only.

import { NextRequest, NextResponse } from 'next/server'
import { getSessionFromRequest, type SessionPayload } from '@/lib/auth'
import { query } from '@/lib/db'
import { logActivity } from '@/lib/activity-log'
import {
  isValidOptionCategory,
  normalizeKioskOptionLabel,
  type KioskGuestOption,
  type KioskOptionCategory,
} from '@/lib/kiosk-guest-options'

const CATEGORY_LABEL: Record<KioskOptionCategory, string> = {
  pic: 'PIC JAI',
  purpose: 'Tujuan Kunjungan',
}

export function canReadKioskOptions(session: SessionPayload | null): boolean {
  return Boolean(session && (session.role === 'ism_admin' || session.role === 'security' || session.role === 'lobby'))
}

export function canManageKioskOptions(session: SessionPayload | null): boolean {
  return Boolean(session && session.role === 'ism_admin')
}

function parseOptionId(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

function requireIsmsAdmin(request: NextRequest): { session: SessionPayload } | { error: NextResponse } {
  const session = getSessionFromRequest(request)
  if (!session) {
    return { error: NextResponse.json({ message: 'Unauthorized.' }, { status: 401 }) }
  }
  if (!canManageKioskOptions(session)) {
    return { error: NextResponse.json({ message: 'Akses ditolak. Hanya Admin ISMS yang dapat mengelola daftar PIC & Tujuan.' }, { status: 403 }) }
  }
  return { session }
}

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request)
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })
  }
  if (!canReadKioskOptions(session)) {
    return NextResponse.json({ message: 'Forbidden.' }, { status: 403 })
  }

  try {
    const categoryParam = request.nextUrl.searchParams.get('category')
    if (categoryParam && !isValidOptionCategory(categoryParam)) {
      return NextResponse.json({ message: 'Kategori tidak valid.' }, { status: 400 })
    }

    const result = categoryParam
      ? await query<KioskGuestOption>(
          `SELECT id, category, label, created_at, updated_at
           FROM kiosk_guest_options
           WHERE category = $1
           ORDER BY lower(label) ASC, id ASC`,
          [categoryParam]
        )
      : await query<KioskGuestOption>(
          `SELECT id, category, label, created_at, updated_at
           FROM kiosk_guest_options
           ORDER BY category ASC, lower(label) ASC, id ASC`
        )

    const options = result.rows
    return NextResponse.json({
      options,
      pics: options.filter((o) => o.category === 'pic'),
      purposes: options.filter((o) => o.category === 'purpose'),
    })
  } catch (error) {
    console.error('[kiosk-options/GET]', error)
    return NextResponse.json({ message: 'Gagal memuat daftar PIC & Tujuan.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = requireIsmsAdmin(request)
  if ('error' in auth) return auth.error

  try {
    const body = await request.json().catch(() => ({})) as { category?: unknown; label?: unknown }
    if (!isValidOptionCategory(body.category)) {
      return NextResponse.json({ message: 'Kategori harus "pic" atau "purpose".' }, { status: 400 })
    }
    const label = normalizeKioskOptionLabel(body.label)
    if (!label) {
      return NextResponse.json({ message: `${CATEGORY_LABEL[body.category]} tidak boleh kosong.` }, { status: 400 })
    }

    const dup = await query<{ id: number }>(
      `SELECT id FROM kiosk_guest_options WHERE category = $1 AND lower(trim(label)) = lower($2) LIMIT 1`,
      [body.category, label]
    )
    if (dup.rows.length > 0) {
      return NextResponse.json({ message: `"${label}" sudah ada di daftar ${CATEGORY_LABEL[body.category]}.` }, { status: 409 })
    }

    const inserted = await query<KioskGuestOption>(
      `INSERT INTO kiosk_guest_options (category, label, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, category, label, created_at, updated_at`,
      [body.category, label, auth.session.username]
    )
    const option = inserted.rows[0]
    await logActivity(auth.session, 'create', 'kiosk_guest_option', option.id, `Menambahkan ${CATEGORY_LABEL[body.category]} "${option.label}"`)
    return NextResponse.json({ option }, { status: 201 })
  } catch (error) {
    console.error('[kiosk-options/POST]', error)
    return NextResponse.json({ message: 'Gagal menambahkan item.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const auth = requireIsmsAdmin(request)
  if ('error' in auth) return auth.error

  try {
    const body = await request.json().catch(() => ({})) as { id?: unknown; label?: unknown }
    const id = parseOptionId(body.id)
    if (!id) {
      return NextResponse.json({ message: 'ID item tidak valid.' }, { status: 400 })
    }
    const label = normalizeKioskOptionLabel(body.label)
    if (!label) {
      return NextResponse.json({ message: 'Nama / label tidak boleh kosong.' }, { status: 400 })
    }

    const existingRes = await query<KioskGuestOption>(
      `SELECT id, category, label, created_at, updated_at FROM kiosk_guest_options WHERE id = $1`,
      [id]
    )
    const existing = existingRes.rows[0]
    if (!existing) {
      return NextResponse.json({ message: 'Item tidak ditemukan.' }, { status: 404 })
    }

    const dup = await query<{ id: number }>(
      `SELECT id FROM kiosk_guest_options
       WHERE category = $1 AND lower(trim(label)) = lower($2) AND id <> $3
       LIMIT 1`,
      [existing.category, label, id]
    )
    if (dup.rows.length > 0) {
      return NextResponse.json({ message: `"${label}" sudah ada di daftar ${CATEGORY_LABEL[existing.category]}.` }, { status: 409 })
    }

    const updated = await query<KioskGuestOption>(
      `UPDATE kiosk_guest_options
       SET label = $1, updated_at = now()
       WHERE id = $2
       RETURNING id, category, label, created_at, updated_at`,
      [label, id]
    )
    const option = updated.rows[0]
    await logActivity(auth.session, 'update', 'kiosk_guest_option', option.id, `Mengubah ${CATEGORY_LABEL[existing.category]} "${existing.label}" menjadi "${option.label}"`)
    return NextResponse.json({ option })
  } catch (error) {
    console.error('[kiosk-options/PATCH]', error)
    return NextResponse.json({ message: 'Gagal memperbarui item.' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const auth = requireIsmsAdmin(request)
  if ('error' in auth) return auth.error

  try {
    const queryId = request.nextUrl.searchParams.get('id')
    const body = queryId ? {} : await request.json().catch(() => ({})) as { id?: unknown }
    const id = parseOptionId(queryId ?? body.id)
    if (!id) {
      return NextResponse.json({ message: 'ID item tidak valid.' }, { status: 400 })
    }

    const deleted = await query<KioskGuestOption>(
      `DELETE FROM kiosk_guest_options
       WHERE id = $1
       RETURNING id, category, label, created_at, updated_at`,
      [id]
    )
    const option = deleted.rows[0]
    if (!option) {
      return NextResponse.json({ message: 'Item tidak ditemukan.' }, { status: 404 })
    }
    await logActivity(auth.session, 'delete', 'kiosk_guest_option', option.id, `Menghapus ${CATEGORY_LABEL[option.category]} "${option.label}"`)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[kiosk-options/DELETE]', error)
    return NextResponse.json({ message: 'Gagal menghapus item.' }, { status: 500 })
  }
}

