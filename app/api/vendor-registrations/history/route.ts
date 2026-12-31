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

      // Semua rombongan berbeda yang pernah datang dari perusahaan ini, terbaru dulu.
      const groupsResult = await query<{
        full_name: string
        id_card: string
        registered_at: string
        companions: { name: string; id_no: string }[]
      }>(
        `SELECT vr.full_name, vr.id_card, vr.registered_at,
                json_agg(json_build_object('name', c.name, 'id_no', c.id_no) ORDER BY c.id) AS companions
         FROM vendor_registrations vr
         JOIN registration_ids c ON c.registration_id = vr.id
           AND c.name IS NOT NULL AND c.name <> ''
           AND c.id_no IS NOT NULL AND c.id_no <> '' AND c.id_no <> '-'
         WHERE lower(trim(vr.company_remark)) = lower(trim($1))
         GROUP BY vr.id
         ORDER BY vr.registered_at DESC, vr.id DESC
         LIMIT 20`,
        [companyParam]
      )
      const seenGroups = new Set<string>()
      const groups = []
      for (const row of groupsResult.rows) {
        const companions = Array.isArray(row.companions) ? row.companions : []
        const key = companions
          .map((c) => `${c.name.toLowerCase()}|${c.id_no.toLowerCase()}`)
          .sort()
          .join(';')
        if (seenGroups.has(key)) continue
        seenGroups.add(key)
        groups.push({
          key,
          registeredAt: row.registered_at,
          mainGuest: { full_name: row.full_name, id_card: row.id_card },
          companions,
        })
        if (groups.length >= 8) break
      }
      const latestGroup = groups[0]
      const companions = latestGroup?.companions ?? []
      return NextResponse.json({
        company: {
          name: companyParam,
          visits,
          lastVisit: visitsResult.rows[0]?.last_visit ?? null,
          picJai: visitsResult.rows[0]?.pic_jai ?? '',
          mainGuest: latestGroup?.mainGuest ?? null,
          lastGuest:
            visitsResult.rows[0]?.last_guest_name
              ? {
                  full_name: visitsResult.rows[0].last_guest_name,
                  id_card: visitsResult.rows[0].last_guest_id_card ?? '',
                }
              : null,
          companions,
          hasCompanions: companions.length > 0,
          groups,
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
