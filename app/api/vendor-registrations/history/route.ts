import { NextRequest, NextResponse } from 'next/server'
import { getKioskAdminFromRequest } from '@/lib/auth'
import { query } from '@/lib/db'

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`

// Past guests (name / company / companions) for autofill when registering a
// returning visitor. Read-only: returns suggestions, never writes.
export async function GET(request: NextRequest) {
  if (!getKioskAdminFromRequest(request)) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })

  const params = request.nextUrl.searchParams
  const q = params.get('q')?.trim() ?? ''
  const companyParam = params.get('company')?.trim() ?? ''
  const companiesQ = params.get('companiesQ')?.trim() ?? ''

  try {
    if (companyParam) {
      const visitsResult = await query<{
        visits: string
        last_visit: string | null
        pic_jai: string | null
        last_guest_name: string | null
        last_guest_id_card: string | null
      }>(
        `SELECT count(*)::text AS visits, max(registered_at) AS last_visit,
                (array_agg(pic_jai ORDER BY registered_at DESC))[1] AS pic_jai,
                (array_agg(full_name ORDER BY registered_at DESC))[1] AS last_guest_name,
                (array_agg(id_card ORDER BY registered_at DESC))[1] AS last_guest_id_card
         FROM vendor_registrations
         WHERE lower(trim(company_remark)) = lower(trim($1))`,
        [companyParam]
      )
      const visits = Number(visitsResult.rows[0]?.visits ?? 0)
      if (!visits) return NextResponse.json({ company: null })

      // Rombongan + tamu utama dari kunjungan terakhir yang memang punya rombongan.
      const latestResult = await query<{ id: number; full_name: string; id_card: string }>(
        `SELECT vr.id, vr.full_name, vr.id_card
         FROM vendor_registrations vr
         WHERE lower(trim(vr.company_remark)) = lower(trim($1))
           AND EXISTS (
             SELECT 1 FROM registration_ids c
             WHERE c.registration_id = vr.id
               AND c.name IS NOT NULL AND c.name <> ''
               AND c.id_no IS NOT NULL AND c.id_no <> '' AND c.id_no <> '-'
           )
         ORDER BY vr.registered_at DESC, vr.id DESC
         LIMIT 1`,
        [companyParam]
      )
      const latest = latestResult.rows[0] ?? null
      const companionsResult = latest
        ? await query<{ name: string; id_no: string }>(
            `SELECT c.name, c.id_no
             FROM registration_ids c
             WHERE c.registration_id = $1
               AND c.name IS NOT NULL AND c.name <> ''
               AND c.id_no IS NOT NULL AND c.id_no <> '' AND c.id_no <> '-'
             ORDER BY c.id`,
            [latest.id]
          )
        : { rows: [] as { name: string; id_no: string }[] }
      const companions = companionsResult.rows
      return NextResponse.json({
        company: {
          name: companyParam,
          visits,
          lastVisit: visitsResult.rows[0]?.last_visit ?? null,
          picJai: visitsResult.rows[0]?.pic_jai ?? '',
          mainGuest: latest ? { full_name: latest.full_name, id_card: latest.id_card } : null,
          lastGuest:
            visitsResult.rows[0]?.last_guest_name
              ? {
                  full_name: visitsResult.rows[0].last_guest_name,
                  id_card: visitsResult.rows[0].last_guest_id_card ?? '',
                }
              : null,
          companions,
          hasCompanions: companions.length > 0,
        },
      })
    }

    const companiesResult = await query<{ name: string }>(
      `SELECT name FROM (
         SELECT company_remark AS name
         FROM vendor_registrations
         WHERE company_remark IS NOT NULL AND trim(company_remark) NOT IN ('', '-')
         UNION
         SELECT name FROM guest_companies
       ) c
       ${companiesQ ? 'WHERE name ILIKE $1' : ''}
       ORDER BY name ASC
       LIMIT 500`,
      companiesQ ? [likePattern(companiesQ)] : []
    )
    const companies = companiesResult.rows.map((r) => r.name)

    if (companiesQ) {
      return NextResponse.json({ history: [], companions: [], companies })
    }

    if (!q.length) {
      return NextResponse.json({ history: [], companions: [], companies })
    }

    const pattern = likePattern(q)
    const peopleResult = await query<{
      full_name: string
      id_card: string
      company_remark: string
      pic_jai: string
      vehicle_plate: string | null
      visits: string
    }>(
      `WITH live AS (
         SELECT full_name AS name, id_card, company_remark, pic_jai, vehicle_plate, registered_at
         FROM vendor_registrations
         WHERE full_name IS NOT NULL AND trim(full_name) <> ''
         UNION ALL
         SELECT c.name, c.id_no, vr.company_remark, vr.pic_jai, vr.vehicle_plate, vr.registered_at
         FROM registration_ids c
         JOIN vendor_registrations vr ON vr.id = c.registration_id
         WHERE c.name IS NOT NULL AND trim(c.name) <> ''
       ),
       matched AS (
         SELECT name, id_card, company_remark, pic_jai, vehicle_plate, registered_at,
                1::bigint AS row_visits, registered_at AS first_seen_at
         FROM live
         WHERE name ILIKE $1 OR id_card ILIKE $1
         UNION ALL
         SELECT d.name, d.id_card, d.company_remark, d.pic_jai, d.vehicle_plate, d.last_visit_at,
                d.visits::bigint, d.first_seen_at
         FROM guest_people d
         WHERE (d.name ILIKE $1 OR d.id_card ILIKE $1)
           AND NOT EXISTS (
             SELECT 1 FROM live l
             WHERE lower(trim(l.name)) = lower(trim(d.name))
               AND lower(trim(COALESCE(NULLIF(l.id_card, ''), '-'))) = lower(trim(d.id_card))
           )
       )
       SELECT (array_agg(trim(name) ORDER BY registered_at DESC))[1] AS full_name,
              (array_agg(id_card ORDER BY registered_at DESC))[1] AS id_card,
              (array_agg(company_remark ORDER BY registered_at DESC))[1] AS company_remark,
              (array_agg(pic_jai ORDER BY registered_at DESC))[1] AS pic_jai,
              (array_agg(vehicle_plate ORDER BY registered_at DESC) FILTER (WHERE vehicle_plate IS NOT NULL))[1] AS vehicle_plate,
              sum(row_visits)::text AS visits
       FROM matched
       GROUP BY lower(trim(name)), lower(trim(COALESCE(NULLIF(id_card, ''), '-')))
       ORDER BY min(first_seen_at) ASC, lower(trim(name)) ASC
       LIMIT 100`,
      [pattern]
    )
    const guests = peopleResult.rows.map((r) => ({ ...r, visits: Number(r.visits) }))

    return NextResponse.json({
      history: guests,
      companions: guests.map((r) => ({
        name: r.full_name,
        id_no: r.id_card,
        company_remark: r.company_remark,
        visits: r.visits,
      })),
      companies,
    })
  } catch (error) {
    console.error('[vendor-registrations/history/GET]', error)
    return NextResponse.json({ message: 'Gagal memuat riwayat.' }, { status: 500 })
  }
}
