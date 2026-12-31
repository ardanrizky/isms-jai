// lib/guest-history.integration.test.ts
//
// Database test for guest history autocomplete + company companion alert.
// Seeds temporary rows tagged with a unique prefix, checks the read-only
// history route, then removes them. Runs with: npm run test:db

import fs from 'node:fs'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { NextRequest } from 'next/server'

const enabled = process.env.ISMS_DB_TESTS === '1'
if (enabled && fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const TAG = `ZZ-HIST-${process.pid}`
const COMPANY_WITH_GROUP = `${TAG} PT Rombongan`
const COMPANY_NO_GROUP = `${TAG} PT Solo`

let db: typeof import('./db')
let cookie = ''

const req = (url: string, method = 'GET', authCookie?: string) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: authCookie ? { cookie: authCookie } : undefined,
  })

describe.skipIf(!enabled)('Guest History Database Integration', () => {
  beforeAll(async () => {
    db = await import('./db')
    const jwt = (await import('jsonwebtoken')).default
    const secret = process.env.JWT_SECRET as string
    const cookieName = process.env.AUTH_COOKIE_NAME ?? 'isms_admin_session'
    cookie = `${cookieName}=${jwt.sign({ sub: 301, username: 'test_hist', role: 'lobby' }, secret, { expiresIn: '10m' })}`

    await cleanup()
  })

  afterAll(async () => {
    if (db) {
      await cleanup()
      await db.pool.end()
    }
  })

  async function cleanup() {
    await db.query(
      `DELETE FROM registration_ids WHERE registration_id IN
         (SELECT id FROM vendor_registrations WHERE company_remark LIKE $1)`,
      [`${TAG}%`]
    )
    await db.query('DELETE FROM vendor_registrations WHERE company_remark LIKE $1', [`${TAG}%`])
    await db.query('DELETE FROM guest_companies WHERE name LIKE $1', [`${TAG}%`])
    await db.query('DELETE FROM guest_people WHERE name LIKE $1', [`${TAG}%`])
  }

  async function insertVisit(opts: {
    company: string
    fullName: string
    idCard: string
    picJai: string
    registeredAt: string
    companions?: Array<{ name: string; id_no: string }>
  }) {
    const reg = await db.query<{ id: number }>(
      `INSERT INTO vendor_registrations
         (full_name, id_card, pic_jai, purpose, company_remark, registered_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [opts.fullName, opts.idCard, opts.picJai, 'Simulasi histori', opts.company, opts.registeredAt]
    )
    const id = reg.rows[0].id
    for (const c of opts.companions ?? []) {
      await db.query(
        'INSERT INTO registration_ids (registration_id, name, id_no) VALUES ($1, $2, $3)',
        [id, c.name, c.id_no]
      )
    }
    return id
  }

  it('requires auth', async () => {
    const historyRoute = await import('@/app/api/vendor-registrations/history/route')
    const res = await historyRoute.GET(req(`/api/vendor-registrations/history?q=${TAG}`))
    expect(res.status).toBe(401)
  })

  it('returns guest, companion, and company suggestions', async () => {
    await insertVisit({
      company: COMPANY_WITH_GROUP,
      fullName: `${TAG} Lead Lama`,
      idCard: '3171000000000001',
      picJai: 'Pak Lama',
      registeredAt: '2026-01-01T08:00:00+07:00',
      companions: [
        { name: `${TAG} Anggota Lama Satu`, id_no: '3171000000000011' },
        { name: `${TAG} Anggota Lama Dua`, id_no: 'SIM: 3171000000000012' },
      ],
    })
    await insertVisit({
      company: COMPANY_WITH_GROUP,
      fullName: `${TAG} Lead Baru`,
      idCard: '3171000000000002',
      picJai: 'Pak Baru',
      registeredAt: '2026-02-01T08:00:00+07:00',
      companions: [
        { name: `${TAG} Anggota Baru Satu`, id_no: '3171000000000021' },
        { name: `${TAG} Anggota Baru Dua`, id_no: 'PASPOR: A1234567' },
      ],
    })
    await insertVisit({
      company: COMPANY_NO_GROUP,
      fullName: `${TAG} Lead Solo`,
      idCard: '3171000000000003',
      picJai: 'Pak Solo',
      registeredAt: '2026-03-01T08:00:00+07:00',
    })

    const historyRoute = await import('@/app/api/vendor-registrations/history/route')

    const byName = await historyRoute.GET(
      req(`/api/vendor-registrations/history?q=${encodeURIComponent(`${TAG} Lead`)}`, 'GET', cookie)
    )
    expect(byName.status).toBe(200)
    const nameData = await byName.json()
    expect(nameData.history.length).toBeGreaterThanOrEqual(2)
    expect(nameData.history.some((h: { full_name: string }) => h.full_name === `${TAG} Lead Baru`)).toBe(true)
    expect(nameData.companions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: `${TAG} Lead Baru`,
          id_no: '3171000000000002',
          company_remark: COMPANY_WITH_GROUP,
        }),
      ])
    )
    expect(nameData.companies).toContain(COMPANY_WITH_GROUP)

    const byCompanion = await historyRoute.GET(
      req(`/api/vendor-registrations/history?q=${encodeURIComponent(`${TAG} Anggota Baru`)}`, 'GET', cookie)
    )
    const companionData = await byCompanion.json()
    expect(companionData.companions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: `${TAG} Anggota Baru Satu`,
          id_no: '3171000000000021',
          company_remark: COMPANY_WITH_GROUP,
          visits: 1,
        }),
        expect.objectContaining({
          name: `${TAG} Anggota Baru Dua`,
          id_no: 'PASPOR: A1234567',
          company_remark: COMPANY_WITH_GROUP,
          visits: 1,
        }),
      ])
    )

    const companyFilter = await historyRoute.GET(
      req(`/api/vendor-registrations/history?companiesQ=${encodeURIComponent(`${TAG} PT`)}`, 'GET', cookie)
    )
    const companyFilterData = await companyFilter.json()
    expect(companyFilterData.companies).toEqual(
      expect.arrayContaining([COMPANY_WITH_GROUP, COMPANY_NO_GROUP])
    )
  })

  it('returns latest companions for exact company match', async () => {
    const historyRoute = await import('@/app/api/vendor-registrations/history/route')

    const res = await historyRoute.GET(
      req(`/api/vendor-registrations/history?company=${encodeURIComponent(COMPANY_WITH_GROUP)}`, 'GET', cookie)
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.company.name).toBe(COMPANY_WITH_GROUP)
    expect(data.company.visits).toBe(2)
    expect(data.company.picJai).toBe('Pak Baru')
    expect(data.company.mainGuest).toEqual({
      full_name: `${TAG} Lead Baru`,
      id_card: '3171000000000002',
    })
    expect(data.company.lastGuest).toEqual({
      full_name: `${TAG} Lead Baru`,
      id_card: '3171000000000002',
    })
    expect(data.company.hasCompanions).toBe(true)
    // Rombongan lama tidak ikut; hanya kunjungan terakhir yang punya rombongan.
    expect(data.company.companions).toEqual([
      { name: `${TAG} Anggota Baru Satu`, id_no: '3171000000000021' },
      { name: `${TAG} Anggota Baru Dua`, id_no: 'PASPOR: A1234567' },
    ])
    expect(data.company.groups).toHaveLength(2)
    expect(data.company.groups[0].companions).toEqual(data.company.companions)
    expect(data.company.groups[1].companions).toEqual([
      { name: `${TAG} Anggota Lama Satu`, id_no: '3171000000000011' },
      { name: `${TAG} Anggota Lama Dua`, id_no: 'SIM: 3171000000000012' },
    ])
  })

  it('keeps older companion groups when the latest visit is a single guest', async () => {
    const company = `${TAG} PT Rombongan Lama`
    await insertVisit({
      company,
      fullName: `${TAG} Rombongan Lama Lead`,
      idCard: '3171000000000051',
      picJai: 'Pak Lama',
      registeredAt: '2026-01-10T08:00:00+07:00',
      companions: [{ name: `${TAG} Rombongan Lama Satu`, id_no: '3171000000000061' }],
    })
    await insertVisit({
      company,
      fullName: `${TAG} Tamu Satuan`,
      idCard: '3171000000000052',
      picJai: 'Pak Lama',
      registeredAt: '2026-01-20T08:00:00+07:00',
    })

    const historyRoute = await import('@/app/api/vendor-registrations/history/route')
    const res = await historyRoute.GET(
      req(`/api/vendor-registrations/history?company=${encodeURIComponent(company)}`, 'GET', cookie)
    )
    const data = await res.json()
    expect(data.company.lastGuest.full_name).toBe(`${TAG} Tamu Satuan`)
    expect(data.company.groups).toHaveLength(1)
    expect(data.company.groups[0].mainGuest.full_name).toBe(`${TAG} Rombongan Lama Lead`)
    expect(data.company.groups[0].companions).toEqual([
      { name: `${TAG} Rombongan Lama Satu`, id_no: '3171000000000061' },
    ])
  })

  it('suggests name matches from one character in registration order', async () => {
    const company = `${TAG} PT Pindah`
    const token = `Ahmad${process.pid}`
    await insertVisit({
      company,
      fullName: `Budi ${token}`,
      idCard: '3171000000000041',
      picJai: 'Pak Pindah',
      registeredAt: '2026-04-02T08:00:00+07:00',
    })
    await insertVisit({
      company,
      fullName: `${token} Santoso`,
      idCard: '3171000000000042',
      picJai: 'Pak Pindah',
      registeredAt: '2026-04-01T08:00:00+07:00',
    })

    const historyRoute = await import('@/app/api/vendor-registrations/history/route')
    const oneChar = await historyRoute.GET(
      req(`/api/vendor-registrations/history?q=${encodeURIComponent(TAG[0])}`, 'GET', cookie)
    )
    expect(oneChar.status).toBe(200)
    const oneCharData = await oneChar.json()
    expect(oneCharData.history.length).toBeGreaterThanOrEqual(1)

    const res = await historyRoute.GET(
      req(`/api/vendor-registrations/history?q=${encodeURIComponent(token)}`, 'GET', cookie)
    )
    const data = await res.json()
    const names: string[] = data.history.map((h: { full_name: string }) => h.full_name)
    expect(names).toContain(`${token} Santoso`)
    expect(names).toContain(`Budi ${token}`)
    expect(names.indexOf(`${token} Santoso`)).toBeLessThan(names.indexOf(`Budi ${token}`))
  })

  it('marks companies without companions and missing companies', async () => {
    const historyRoute = await import('@/app/api/vendor-registrations/history/route')

    const noGroup = await historyRoute.GET(
      req(`/api/vendor-registrations/history?company=${encodeURIComponent(COMPANY_NO_GROUP)}`, 'GET', cookie)
    )
    const noGroupData = await noGroup.json()
    expect(noGroupData.company.visits).toBe(1)
    expect(noGroupData.company.hasCompanions).toBe(false)
    expect(noGroupData.company.companions).toEqual([])
    expect(noGroupData.company.lastGuest).toEqual({
      full_name: `${TAG} Lead Solo`,
      id_card: '3171000000000003',
    })

    const missing = await historyRoute.GET(
      req(`/api/vendor-registrations/history?company=${encodeURIComponent(`${TAG} Tidak Ada`)}`, 'GET', cookie)
    )
    const missingData = await missing.json()
    expect(missingData.company).toBeNull()
  })

  it('keeps company and guest suggestions after the registration is deleted', async () => {
    const company = `${TAG} PT Dihapus`
    const id = await insertVisit({
      company,
      fullName: `${TAG} Tamu Dihapus`,
      idCard: '3171000000000099',
      picJai: 'Pak Hapus',
      registeredAt: '2026-05-01T08:00:00+07:00',
      companions: [{ name: `${TAG} Rombongan Dihapus`, id_no: '3171000000000098' }],
    })
    await db.query('DELETE FROM vendor_registrations WHERE id = $1', [id])

    const historyRoute = await import('@/app/api/vendor-registrations/history/route')
    const companies = await historyRoute.GET(
      req(`/api/vendor-registrations/history?companiesQ=${encodeURIComponent(`${TAG} PT Dihapus`)}`, 'GET', cookie)
    )
    expect((await companies.json()).companies).toContain(company)

    const guests = await historyRoute.GET(
      req(`/api/vendor-registrations/history?q=${encodeURIComponent(`${TAG} Tamu Dihapus`)}`, 'GET', cookie)
    )
    const guestData = await guests.json()
    expect(guestData.history.some((h: { full_name: string }) => h.full_name === `${TAG} Tamu Dihapus`)).toBe(true)

    const companions = await historyRoute.GET(
      req(`/api/vendor-registrations/history?q=${encodeURIComponent(`${TAG} Rombongan Dihapus`)}`, 'GET', cookie)
    )
    const companionData = await companions.json()
    expect(companionData.companions.some((h: { name: string }) => h.name === `${TAG} Rombongan Dihapus`)).toBe(true)
  })
})
