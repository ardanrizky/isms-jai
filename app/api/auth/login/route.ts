// app/api/auth/login/route.ts
import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { query } from '@/lib/db'
import { getJwtSecret, isHttpsRequest } from '@/lib/auth'
import { isLoginLocked, recordLoginFailure, recordLoginSuccess } from '@/lib/rate-limit'
import { accountTypeMatches, parseLoginAccountType, parseLoginScope, scopeMatches } from '@/lib/login-scope'

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME ?? 'isms_admin_session'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? '8h'
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 8 // 8 hours

type AdminRow = {
  id: number
  username: string
  email: string | null
  password_hash: string
  role: 'ism_admin' | 'lobby' | 'security' | 'approver' | 'it' | 'section'
  department_id: number | null
  section_id: number | null
}

export async function POST(request: NextRequest) {
  try {
    const { username, password, departmentId, sectionId, accountType: rawAccountType } = await request.json()

    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return NextResponse.json({ message: 'Username/Email dan password wajib diisi.' }, { status: 400 })
    }

    const scope = parseLoginScope(departmentId, sectionId)
    if (!scope) {
      return NextResponse.json({ message: 'Pilih departemen dan section yang valid.' }, { status: 400 })
    }
    const hasAccountType = rawAccountType !== undefined && rawAccountType !== null && rawAccountType !== ''
    const accountType = hasAccountType ? parseLoginAccountType(rawAccountType) : null
    if (hasAccountType && !accountType) {
      return NextResponse.json({ message: 'Jenis akun tidak valid.' }, { status: 400 })
    }
    if (accountType === 'section' && scope.departmentId === null) {
      return NextResponse.json({ message: 'Pilih departemen dan section yang valid.' }, { status: 400 })
    }
    if (accountType && accountType !== 'section' && scope.departmentId !== null) {
      return NextResponse.json({ message: 'Akun ini tidak memakai departemen dan section.' }, { status: 400 })
    }

    const cleanIdentifier = username.trim()
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
    const rateLimitKey = `${ip}:${cleanIdentifier.toLowerCase()}`
    const lockedForSeconds = isLoginLocked(rateLimitKey)
    if (lockedForSeconds) {
      return NextResponse.json(
        { message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(lockedForSeconds / 60)} menit.` },
        { status: 429 }
      )
    }

    // Support logging in via username or email (case-insensitive & trimmed)
    const result = await query<AdminRow>(
      'SELECT id, username, email, password_hash, role, department_id, section_id FROM admins WHERE LOWER(TRIM(username)) = LOWER(TRIM($1)) OR (email IS NOT NULL AND LOWER(TRIM(email)) = LOWER(TRIM($1))) LIMIT 1',
      [cleanIdentifier]
    )
    const admin = result.rows[0]

    // Same generic message whether the username doesn't exist, the password is
    // wrong, or the selected department/section doesn't match the account.
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
      recordLoginFailure(rateLimitKey)
      return NextResponse.json({ message: 'Username, password, atau pilihan departemen/section tidak sesuai.' }, { status: 401 })
    }

    if (scope.departmentId !== null) {
      if (scope.sectionId !== null) {
        const section = await query<{ id: number }>(
          'SELECT id FROM sections WHERE id = $1 AND department_id = $2',
          [scope.sectionId, scope.departmentId]
        )
        if (section.rows.length === 0) {
          recordLoginFailure(rateLimitKey)
          return NextResponse.json({ message: 'Section tidak ditemukan pada departemen yang dipilih.' }, { status: 400 })
        }
      } else {
        const dept = await query<{ id: number }>('SELECT id FROM departments WHERE id = $1', [scope.departmentId])
        if (dept.rows.length === 0) {
          recordLoginFailure(rateLimitKey)
          return NextResponse.json({ message: 'Departemen tidak ditemukan.' }, { status: 400 })
        }
        const sections = await query<{ id: number }>(
          'SELECT id FROM sections WHERE department_id = $1 LIMIT 1',
          [scope.departmentId]
        )
        if (sections.rows.length > 0) {
          recordLoginFailure(rateLimitKey)
          return NextResponse.json({ message: 'Pilih section pada departemen yang dipilih.' }, { status: 400 })
        }
      }
    }

    if (!scopeMatches(admin, scope) || (accountType && !accountTypeMatches(admin.role, accountType))) {
      recordLoginFailure(rateLimitKey)
      return NextResponse.json({ message: 'Username, password, atau pilihan jenis akun tidak sesuai.' }, { status: 401 })
    }

    recordLoginSuccess(rateLimitKey)

    const signOptions: SignOptions = {
      expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'],
    }
    const token = jwt.sign({ sub: admin.id, username: admin.username, role: admin.role }, getJwtSecret(), signOptions)

    const response = NextResponse.json({
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        role: admin.role,
        department_id: admin.department_id,
        section_id: admin.section_id,
      },
    })

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttpsRequest(request),
      sameSite: 'lax',
      path: '/',
      maxAge: COOKIE_MAX_AGE_SECONDS,
    })

    return response
  } catch (error) {
    console.error('[auth/login]', error)
    return NextResponse.json({ message: 'Terjadi kesalahan pada server.' }, { status: 500 })
  }
}
