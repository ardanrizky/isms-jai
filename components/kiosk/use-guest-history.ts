'use client'

import { useCallback, useEffect, useState } from 'react'
import { API_BASE_PATH } from '@/lib/config'
import type { CompanyHistory } from '@/components/kiosk/kiosk-shared'

export type GuestHistory = {
  full_name: string
  id_card: string
  company_remark: string
  pic_jai: string
  visits: number
}

export type CompanionSuggestion = {
  name: string
  id_no: string
  company_remark: string
  visits: number
}

export function useGuestHistory() {
  const [history, setHistory] = useState<GuestHistory[]>([])
  const [companions, setCompanions] = useState<CompanionSuggestion[]>([])
  const [companies, setCompanies] = useState<string[]>([])
  const [companyInfo, setCompanyInfo] = useState<CompanyHistory | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`${API_BASE_PATH}/api/vendor-registrations/history?q=`, { cache: 'no-store', credentials: 'include', signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.companies)) setCompanies(data.companies)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [])

  const search = useCallback((q: string, signal?: AbortSignal) => {
    const term = q.trim()
    if (!term) {
      setHistory([])
      setCompanions([])
      return Promise.resolve()
    }
    return fetch(`${API_BASE_PATH}/api/vendor-registrations/history?q=${encodeURIComponent(term)}`, {
      cache: 'no-store',
      credentials: 'include',
      signal,
    })
      .then((res) => (res.ok ? res.json() : { history: [], companions: [], companies: [] }))
      .then((data) => {
        setHistory(data.history ?? [])
        setCompanions(data.companions ?? [])
        if (Array.isArray(data.companies)) {
          setCompanies((prev) => Array.from(new Set([...prev, ...data.companies])))
        }
      })
      .catch(() => {})
  }, [])

  const searchCompanies = useCallback((q: string, signal?: AbortSignal) => {
    const term = q.trim()
    if (term.length < 2) return Promise.resolve()
    return fetch(`${API_BASE_PATH}/api/vendor-registrations/history?companiesQ=${encodeURIComponent(term)}`, {
      cache: 'no-store',
      credentials: 'include',
      signal,
    })
      .then((res) => (res.ok ? res.json() : { companies: [] }))
      .then((data) => {
        if (Array.isArray(data.companies)) {
          setCompanies((prev) => Array.from(new Set([...prev, ...data.companies])))
        }
      })
      .catch(() => {})
  }, [])

  const searchCompanions = useCallback((q: string, signal?: AbortSignal) => {
    const term = q.trim()
    if (!term) {
      setCompanions([])
      return Promise.resolve()
    }
    return fetch(`${API_BASE_PATH}/api/vendor-registrations/history?q=${encodeURIComponent(term)}`, {
      cache: 'no-store',
      credentials: 'include',
      signal,
    })
      .then((res) => (res.ok ? res.json() : { companions: [] }))
      .then((data) => setCompanions(data.companions ?? []))
      .catch(() => {})
  }, [])

  const lookupCompany = useCallback((name: string, signal?: AbortSignal) => {
    const term = name.trim()
    if (term.length < 2) {
      setCompanyInfo(null)
      return Promise.resolve()
    }
    return fetch(`${API_BASE_PATH}/api/vendor-registrations/history?company=${encodeURIComponent(term)}`, {
      cache: 'no-store',
      credentials: 'include',
      signal,
    })
      .then((res) => (res.ok ? res.json() : { company: null }))
      .then((data) => setCompanyInfo(data.company ?? null))
      .catch(() => {})
  }, [])

  return { history, companions, companies, companyInfo, setCompanyInfo, search, searchCompanies, searchCompanions, lookupCompany }
}
