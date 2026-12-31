// app/api/vendor-registrations/scan/route.ts
//
// "Scan Kartu" at a kiosk: one scan of a card does what that card calls for at
// that post, so nobody has to look the guest up in the list first.
//
// Security (the single kiosk at /security)
//   - a Security card a guest is holding      → scan OUT: the visit is closed;
//   - a work-area card a guest holds          → scan OUT: taken back, guest
//     holds the Security card again;
//   - a direct-registration card              → scan OUT: visit is closed;
//   - a card nobody holds                     → scan IN: the guests waiting for
//     approval are returned, to pick who gets this card.
// Legacy lobby station (kept for the old lobby role/API callers)
//   - a Lobby card a guest is holding         → scan OUT: taken back (the guest
//     goes back to the Security card, or the visit is closed when the Lobby
//     registered the guest itself);
//   - a Security card a guest arrives with    → 'swap': the guest is returned so
//     the Lobby can scan the Lobby card to hand over;
//   - a card nobody holds                     → 'unknown': register a new guest
//     with it.
// Two guests can hold the same number on different kinds of card (the sets are
// separate): then 'choose' lists them and the scan is repeated with `id`.

import { NextRequest, NextResponse } from 'next/server'
import { getKioskAdminFromRequest } from '@/lib/auth'
import { query } from '@/lib/db'
import { LOBBY_CARD_LABEL, lobbyCardKind, normalizeCardNo } from '@/lib/card-ranges'
import { returnSpecialAreaCard } from '@/lib/special-area'
import { returnPhotographyCard } from '@/lib/photo-card'
import { ensureRegistrationIdsColumns } from '@/lib/registration-companions'
import { buildRegistrationScanEntry, formatCardDisplayName, type ScanHistoryEntry } from '@/lib/kiosk-scan-history'

const clock = (at: string) => new Date(at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })

export const dynamic = 'force-dynamic'

type CardType = 'visitor' | 'vendor' | 'supplier' | 'affiliate' | 'special_area' | 'photography'
type SecurityCardType = 'visitor' | 'vendor' | 'supplier'
type Row = {
  id: number
  full_name: string
  pic_jai: string
  company_remark: string
  entry_path: 'security' | 'lobby_affiliate'
  stage: 'pending_approval' | 'active' | 'closed'
  current_card_type: CardType | null
  security_card_type: 'visitor' | 'vendor' | 'supplier'
  security_card_barcode: string | null
  at_work_area: boolean
  entry_at: string | null
  exit_at: string | null
}

const SELECT_COLUMNS = `id, full_name, id_card, pic_jai, purpose, company_remark,
  registered_at, entry_at, exit_at, created_by, entry_path, registered_station, stage, current_card_type,
  visitor_card_barcode, vendor_card_barcode, affiliate_card_barcode,
  special_area_card_barcode, photography_card_barcode, supplier_card_barcode,
  security_card_type, security_card_barcode, at_work_area, closed_note, vehicle_plate`

const CARD_LABEL: Record<CardType, string> = {
  visitor: 'Visitor', vendor: 'Vendor', supplier: 'Supplier', affiliate: 'Affiliate', special_area: 'Special Area', photography: 'Photography',
}
// "Holds a Lobby card with this number": the card in hand is not the Security one.
const HOLDS_LOBBY_CARD = `stage = 'active' AND (entry_path <> 'security' OR at_work_area) AND (
  (current_card_type = 'visitor' AND visitor_card_barcode = $1) OR
  (current_card_type = 'vendor' AND vendor_card_barcode = $1) OR
  (current_card_type = 'affiliate' AND affiliate_card_barcode = $1) OR
  (current_card_type = 'special_area' AND special_area_card_barcode = $1) OR
  (current_card_type = 'photography' AND photography_card_barcode = $1))`

export async function POST(request: NextRequest) {
  const session = getKioskAdminFromRequest(request)
  if (!session) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })

  try {
    await ensureRegistrationIdsColumns()
    const body = await request.json().catch(() => ({})) as { barcode?: string; station?: string; id?: number; mode?: string }
    const barcode = normalizeCardNo(body.barcode)
    if (!barcode) return NextResponse.json({ message: 'Barcode wajib diisi.' }, { status: 400 })
    const station = body.station === 'security' || body.station === 'lobby'
      ? body.station
      : session.role === 'security' ? 'security' : 'lobby'
    const pick = Number.isInteger(body.id) ? Number(body.id) : null
    const only = (rows: Row[]) => (pick ? rows.filter((row) => row.id === pick) : rows)

    if (station === 'security') {
      const holders = only((await query<Row>(
        `SELECT ${SELECT_COLUMNS} FROM vendor_registrations
         WHERE stage = 'active' AND entry_path = 'security' AND security_card_barcode = $1 ORDER BY entry_at DESC`, [barcode]
      )).rows)
      if (holders.length > 1) return NextResponse.json({ result: 'choose', candidates: holders, message: 'Nomor ini dipakai di lebih dari satu jenis kartu: pilih tamunya.' })
      if (holders.length === 1) {
        const guest = holders[0]
        if (guest.at_work_area) {
          return NextResponse.json({ result: 'blocked', registration: guest, message: `${guest.full_name} (${guest.company_remark}) masih memegang kartu kerja: kembalikan kartu kerjanya dulu, baru kartu Security bisa ditutup. (Kartu kerjanya hilang? Pakai "Tutup Manual" di daftar.)` }, { status: 409 })
        }
        const closed = await query<Row>(
          `UPDATE vendor_registrations SET stage = 'closed', current_card_type = NULL, at_work_area = false, exit_at = now()
           WHERE id = $1 AND stage = 'active' RETURNING ${SELECT_COLUMNS}`, [guest.id]
        )
        const updated = closed.rows[0] ?? guest
        const scanRecord = buildRegistrationScanEntry(updated, 'out', { cardType: guest.security_card_type, cardNumber: barcode })
        return NextResponse.json({
          result: 'out',
          registration: updated,
          scanRecord,
          message: `Scan out: ${guest.full_name} (${guest.company_remark}) keluar, kartu ${CARD_LABEL[guest.security_card_type]} ${barcode} dikembalikan.`,
        })
      }
      // A guest holding a work-area card while its Security card is still out: take the work card back.
      const workHolders = await query<Row>(
        `SELECT ${SELECT_COLUMNS} FROM vendor_registrations
         WHERE stage = 'active' AND entry_path = 'security' AND at_work_area AND (
           (current_card_type = 'visitor' AND visitor_card_barcode = $1) OR
           (current_card_type = 'vendor' AND vendor_card_barcode = $1) OR
           (current_card_type = 'supplier' AND supplier_card_barcode = $1) OR
           (current_card_type = 'affiliate' AND affiliate_card_barcode = $1) OR
           (current_card_type = 'special_area' AND special_area_card_barcode = $1) OR
           (current_card_type = 'photography' AND photography_card_barcode = $1))
         ORDER BY entry_at DESC LIMIT 1`, [barcode]
      )
      if (workHolders.rows.length > 0) {
        const guest = workHolders.rows[0]
        const cardType = guest.current_card_type as CardType
        const card = CARD_LABEL[cardType]
        const column = `${guest.security_card_type}_card_barcode`
        const back = await query<Row>(
          `UPDATE vendor_registrations
           SET current_card_type = security_card_type, ${column} = security_card_barcode, at_work_area = false
           WHERE id = $1 AND stage = 'active' RETURNING ${SELECT_COLUMNS}`, [guest.id]
        )
        const updated = back.rows[0] ?? guest
        const scanRecord = buildRegistrationScanEntry(updated, 'returned', { cardType, cardNumber: barcode })
        return NextResponse.json({
          result: 'returned',
          registration: updated,
          scanRecord,
          message: `Scan out: kartu ${card} ${barcode} dari ${guest.full_name} (${guest.company_remark}) diterima. Tamu kembali memegang kartu ${CARD_LABEL[guest.security_card_type]} Security.`,
        })
      }
      // Direct cards issued from the Security quick-register buttons are returned here too.
      const directHolders = await query<Row>(
        `SELECT ${SELECT_COLUMNS} FROM vendor_registrations
         WHERE stage = 'active' AND entry_path <> 'security' AND (
           (current_card_type = 'visitor' AND visitor_card_barcode = $1) OR
           (current_card_type = 'vendor' AND vendor_card_barcode = $1) OR
           (current_card_type = 'supplier' AND supplier_card_barcode = $1) OR
           (current_card_type = 'affiliate' AND affiliate_card_barcode = $1) OR
           (current_card_type = 'special_area' AND special_area_card_barcode = $1) OR
           (current_card_type = 'photography' AND photography_card_barcode = $1))
         ORDER BY entry_at DESC`, [barcode]
      )
      if (directHolders.rows.length > 0) {
        const guest = directHolders.rows[0]
        const cardType = guest.current_card_type as CardType
        const card = CARD_LABEL[cardType]
        const closed = await query<Row>(
          `UPDATE vendor_registrations SET stage = 'closed', current_card_type = NULL, exit_at = now()
           WHERE id = $1 AND stage = 'active' RETURNING ${SELECT_COLUMNS}`, [guest.id]
        )
        const updated = closed.rows[0] ?? guest
        const scanRecord = buildRegistrationScanEntry(updated, 'out', { cardType, cardNumber: barcode })
        return NextResponse.json({
          result: 'out',
          registration: updated,
          scanRecord,
          message: `Scan out: ${guest.full_name} (${guest.company_remark}) keluar, kartu ${card} ${barcode} dikembalikan.`,
        })
      }
      // A companion holding a Security card coming back
      const compHolders = await query<{
        comp_id: number
        name: string
        card_barcode: string
        registration_id: number
        full_name: string
        company_remark: string
        entry_at: string | null
        security_card_type: SecurityCardType
      }>(
        `SELECT c.id AS comp_id, c.name, c.card_barcode, c.registration_id, vr.full_name, vr.company_remark, vr.entry_at, vr.security_card_type
         FROM registration_ids c
         JOIN vendor_registrations vr ON vr.id = c.registration_id
         WHERE vr.stage = 'active' AND vr.entry_path = 'security'
           AND LOWER(TRIM(c.card_barcode)) = LOWER(TRIM($1))
           AND c.returned_at IS NULL
         ORDER BY vr.entry_at DESC LIMIT 1`,
        [barcode]
      )
      if (compHolders.rows.length > 0) {
        const comp = compHolders.rows[0]
        const returned = await query<{ returned_at: string }>('UPDATE registration_ids SET returned_at = now() WHERE id = $1 RETURNING returned_at', [comp.comp_id])
        const exitAt = returned.rows[0]?.returned_at ?? new Date().toISOString()
        const scanRecord: ScanHistoryEntry = {
          id: `comp-${comp.comp_id}`,
          registrationId: comp.registration_id,
          companyName: comp.company_remark || '-',
          guestName: `${comp.name} (rombongan ${comp.full_name})`,
          cardLabel: formatCardDisplayName(comp.security_card_type, comp.card_barcode),
          cardType: comp.security_card_type,
          cardNumber: comp.card_barcode,
          entryAt: comp.entry_at,
          exitAt,
          direction: 'out',
          activityAt: exitAt,
        }
        return NextResponse.json({
          result: 'out',
          scanRecord,
          message: `Scan out: kartu Security ${barcode} dari anggota rombongan ${comp.name} (${comp.company_remark}) dikembalikan.`
        })
      }
      // A Special Area ID card coming back: the permit's exit time becomes now.
      const areaReturn = await returnSpecialAreaCard(barcode, session.username)
      if (areaReturn) {
        const exitAt = areaReturn.returned_at ?? areaReturn.to_at
        const scanRecord: ScanHistoryEntry = {
          id: `sa-${areaReturn.id}-${barcode}`,
          companyName: areaReturn.org_company || '-',
          guestName: areaReturn.requester_name,
          cardLabel: formatCardDisplayName('special_area', barcode),
          cardType: 'special_area',
          cardNumber: barcode,
          entryAt: areaReturn.from_at,
          exitAt,
          direction: 'out',
          activityAt: exitAt,
        }
        return NextResponse.json({
          result: 'out',
          permit: areaReturn,
          scanRecord,
          message: `Scan out: kartu Special Area ${barcode} dari ${areaReturn.requester_name} (${areaReturn.org_company}) dikembalikan. Jam keluar tercatat ${clock(areaReturn.to_at)}.`,
        })
      }
      // A Photography ID card coming back: the permit's exit time becomes now.
      const photoReturn = await returnPhotographyCard(barcode, session.username)
      if (photoReturn) {
        const exitAt = photoReturn.to_at
        const scanRecord: ScanHistoryEntry = {
          id: `photo-${photoReturn.id}-${barcode}`,
          companyName: photoReturn.dept_or_company || '-',
          guestName: photoReturn.requester_name,
          cardLabel: formatCardDisplayName('photography', barcode),
          cardType: 'photography',
          cardNumber: barcode,
          entryAt: photoReturn.from_at,
          exitAt,
          direction: 'out',
          activityAt: exitAt,
        }
        return NextResponse.json({
          result: 'out',
          photo: photoReturn,
          scanRecord,
          message: `Scan out: kartu Photography ${barcode} dari ${photoReturn.requester_name} (${photoReturn.dept_or_company}) dikembalikan. Jam selesai tercatat ${clock(photoReturn.to_at)}.`,
        })
      }
      // "Pengembalian Kartu ID": this window only takes cards back — it never hands one out.
      if (body.mode === 'return') {
        return NextResponse.json({ result: 'unknown', message: `Kartu ${barcode} tidak sedang dipakai tamu mana pun: tidak ada yang perlu dikembalikan.` })
      }
      // nobody holds it: a card about to be handed to a guest who is waiting
      const waiting = (await query<Row>(
        `SELECT ${SELECT_COLUMNS} FROM vendor_registrations WHERE stage = 'pending_approval' ORDER BY registered_at ASC`
      )).rows
      if (waiting.length === 0) {
        return NextResponse.json({ result: 'unknown', message: `Kartu ${barcode} tidak sedang dipakai tamu dan belum ada yang menunggu approval. Daftarkan tamunya dulu.` })
      }
      return NextResponse.json({ result: 'in', candidates: waiting, message: 'Scan in: kartu ini belum dipakai. Berikan kepada:' })
    }

    // Legacy lobby station
    const holders = only((await query<Row>(`SELECT ${SELECT_COLUMNS} FROM vendor_registrations WHERE ${HOLDS_LOBBY_CARD} ORDER BY entry_at DESC`, [barcode])).rows)
    if (holders.length > 1) return NextResponse.json({ result: 'choose', candidates: holders, message: 'Nomor ini dipakai di lebih dari satu jenis kartu: pilih tamunya.' })
    if (holders.length === 1) {
      const guest = holders[0]
      const cardType = guest.current_card_type as CardType
      const card = CARD_LABEL[cardType]
      if (guest.entry_path === 'security') {
        // back on the Security card; the visit is closed at Security
        const column = `${guest.security_card_type}_card_barcode`
        const back = await query<Row>(
          `UPDATE vendor_registrations
           SET current_card_type = security_card_type, ${column} = security_card_barcode, at_work_area = false
           WHERE id = $1 AND stage = 'active' RETURNING ${SELECT_COLUMNS}`, [guest.id]
        )
        const updated = back.rows[0] ?? guest
        const scanRecord = buildRegistrationScanEntry(updated, 'returned', { cardType, cardNumber: barcode })
        return NextResponse.json({
          result: 'returned',
          registration: updated,
          scanRecord,
          message: `Scan out: kartu ${card} ${barcode} Lobby dari ${guest.full_name} (${guest.company_remark}) diterima. Tamu kembali memegang kartu ${CARD_LABEL[guest.security_card_type]} Security.`,
        })
      }
      const closed = await query<Row>(
        `UPDATE vendor_registrations SET stage = 'closed', current_card_type = NULL, exit_at = now()
         WHERE id = $1 AND stage = 'active' RETURNING ${SELECT_COLUMNS}`, [guest.id]
      )
      const updated = closed.rows[0] ?? guest
      const scanRecord = buildRegistrationScanEntry(updated, 'out', { cardType, cardNumber: barcode })
      return NextResponse.json({
        result: 'out',
        registration: updated,
        scanRecord,
        message: `Scan out: ${guest.full_name} (${guest.company_remark}) keluar, kartu ${card} ${barcode} dikembalikan.`,
      })
    }
    // A Special Area ID card coming back: the permit's exit time becomes now.
    const areaReturn = await returnSpecialAreaCard(barcode, session.username)
    if (areaReturn) {
      const exitAt = areaReturn.returned_at ?? areaReturn.to_at
      const scanRecord: ScanHistoryEntry = {
        id: `sa-${areaReturn.id}-${barcode}`,
        companyName: areaReturn.org_company || '-',
        guestName: areaReturn.requester_name,
        cardLabel: formatCardDisplayName('special_area', barcode),
        cardType: 'special_area',
        cardNumber: barcode,
        entryAt: areaReturn.from_at,
        exitAt,
        direction: 'out',
        activityAt: exitAt,
      }
      return NextResponse.json({
        result: 'out',
        permit: areaReturn,
        scanRecord,
        message: `Scan out: kartu Special Area ${barcode} dari ${areaReturn.requester_name} (${areaReturn.org_company}) dikembalikan. Jam keluar tercatat ${clock(areaReturn.to_at)}.`,
      })
    }
    // A Photography ID card coming back: the permit's exit time becomes now.
    const photoReturn = await returnPhotographyCard(barcode, session.username)
    if (photoReturn) {
      const exitAt = photoReturn.to_at
      const scanRecord: ScanHistoryEntry = {
        id: `photo-${photoReturn.id}-${barcode}`,
        companyName: photoReturn.dept_or_company || '-',
        guestName: photoReturn.requester_name,
        cardLabel: formatCardDisplayName('photography', barcode),
        cardType: 'photography',
        cardNumber: barcode,
        entryAt: photoReturn.from_at,
        exitAt,
        direction: 'out',
        activityAt: exitAt,
      }
      return NextResponse.json({
        result: 'out',
        photo: photoReturn,
        scanRecord,
        message: `Scan out: kartu Photography ${barcode} dari ${photoReturn.requester_name} (${photoReturn.dept_or_company}) dikembalikan. Jam selesai tercatat ${clock(photoReturn.to_at)}.`,
      })
    }
    // "Pengembalian Kartu ID": this window only takes Lobby cards back — it never starts a swap.
    if (body.mode === 'return') {
      const security = (await query<Row>(
        `SELECT ${SELECT_COLUMNS} FROM vendor_registrations
         WHERE stage = 'active' AND entry_path = 'security' AND NOT at_work_area AND security_card_barcode = $1 LIMIT 1`, [barcode]
      )).rows[0]
      return NextResponse.json(security
        ? { result: 'blocked', registration: security, message: `Ini kartu ${CARD_LABEL[security.security_card_type]} Security milik ${security.full_name}: dikembalikan di Security, bukan di Lobby.` }
        : { result: 'unknown', message: 'Kartu ini tidak sedang dipakai tamu mana pun: tidak ada yang perlu dikembalikan.' })
    }
    // a guest arriving from Security with its card
    const arriving = only((await query<Row>(
      `SELECT ${SELECT_COLUMNS} FROM vendor_registrations
       WHERE stage = 'active' AND entry_path = 'security' AND NOT at_work_area AND security_card_barcode = $1 ORDER BY entry_at DESC`, [barcode]
    )).rows)
    if (arriving.length > 1) return NextResponse.json({ result: 'choose', candidates: arriving, message: 'Nomor ini dipakai di lebih dari satu jenis kartu Security: pilih tamunya.' })
    if (arriving.length === 1) {
      return NextResponse.json({ result: 'swap', registration: arriving[0], message: `Scan in: ${arriving[0].full_name} membawa kartu ${CARD_LABEL[arriving[0].security_card_type]} Security. Scan kartu Lobby yang akan diberikan.` })
    }
    // Nobody holds it: the number itself says what kind of Lobby card it is.
    const kind = lobbyCardKind(barcode)
    if (kind === 'special_area' || kind === 'photography') {
      return NextResponse.json({ result: 'unknown', cardKind: kind, message: `${barcode} adalah kartu ${LOBBY_CARD_LABEL[kind]} dan sedang tidak dipakai. Kartu ini dicatat lewat ${kind === 'photography' ? 'Izin Foto/Video' : 'Izin Masuk Area Special'}, bukan lewat pendaftaran tamu.` })
    }
    if (!kind) {
      return NextResponse.json({ result: 'unknown', cardKind: null, message: `${barcode} bukan nomor kartu Lobby dan tidak sedang dipakai tamu mana pun. Kartu Lobby: Vendor L1001–L1208, Visitor L2001–L2030, Affiliate L4001–L4030.` })
    }
    return NextResponse.json({ result: 'unknown', cardKind: kind, message: `${barcode} adalah kartu ${LOBBY_CARD_LABEL[kind]} dan sedang tidak dipakai. Daftarkan tamu baru dengan kartu ini:` })
  } catch (error) {
    console.error('[vendor-registrations/scan]', error)
    return NextResponse.json({ message: 'Gagal memproses scan kartu.' }, { status: 500 })
  }
}
