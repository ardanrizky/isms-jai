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

    const companiesResult = await query<{ company_remark: string }>(
      `SELECT DISTINCT company_remark
       FROM vendor_registrations
       WHERE company_remark IS NOT NULL AND company_remark <> '' AND company_remark <> '-'
       ${companiesQ ? 'AND company_remark ILIKE $1' : ''}
       ORDER BY company_remark ASC
       LIMIT 100`,
      companiesQ ? [likePattern(companiesQ)] : []
    )
    const companies = companiesResult.rows.map((r) => r.company_remark)

    if (companiesQ) {
      return NextResponse.json({ history: [], companions: [], companies })
    }

    if (!q.length) {
      return NextResponse.json({ history: [], companions: [], companies })
    }

    const pattern = likePattern(q)
    const [historyResult, companionsResult] = await Promise.all([
      query<{ full_name: string; id_card: string; company_remark: string; pic_jai: string; vehicle_plate: string | null; visits: string }>(
        `SELECT full_name, id_card, company_remark,
                (array_agg(pic_jai ORDER BY registered_at DESC))[1] AS pic_jai,
                (array_agg(vehicle_plate ORDER BY registered_at DESC) FILTER (WHERE vehicle_plate IS NOT NULL))[1] AS vehicle_plate,
                count(*)::text AS visits
         FROM vendor_registrations
         WHERE full_name ILIKE $1
         GROUP BY full_name, id_card, company_remark
         ORDER BY min(registered_at) ASC, full_name ASC
         LIMIT 8`,
        [pattern]
      ),
      query<{ name: string; id_no: string; company_remark: string; visits: string }>(
        `SELECT name, id_no,
                (array_agg(company_remark ORDER BY registered_at DESC))[1] AS company_remark,
                count(*)::text AS visits
         FROM (
           SELECT c.name, c.id_no, vr.company_remark, vr.registered_at
           FROM registration_ids c
           JOIN vendor_registrations vr ON vr.id = c.registration_id
           WHERE (c.name ILIKE $1 OR c.id_no ILIKE $1)
             AND c.name IS NOT NULL AND c.name <> ''
             AND c.id_no IS NOT NULL AND c.id_no <> '' AND c.id_no <> '-'
           UNION ALL
           SELECT vr.full_name AS name, vr.id_card AS id_no, vr.company_remark, vr.registered_at
           FROM vendor_registrations vr
           WHERE (vr.full_name ILIKE $1 OR vr.id_card ILIKE $1)
             AND vr.full_name IS NOT NULL AND vr.full_name <> ''
             AND vr.id_card IS NOT NULL AND vr.id_card <> '' AND vr.id_card <> '-'
         ) s
         GROUP BY name, id_no
         ORDER BY min(registered_at) ASC, name ASC
         LIMIT 8`,
        [pattern]
      ).catch(() => ({ rows: [] as { name: string; id_no: string; company_remark: string; visits: string }[] })),
    ])

    return NextResponse.json({
      history: historyResult.rows.map((r) => ({ ...r, visits: Number(r.visits) })),
      companions: companionsResult.rows.map((r) => ({ ...r, visits: Number(r.visits) })),
      companies,
    })
  } catch (error) {
    console.error('[vendor-registrations/history/GET]', error)
    return NextResponse.json({ message: 'Gagal memuat riwayat.' }, { status: 500 })
  }
}
