'use client'

import { BarChart3, PieChart, TrendingUp } from 'lucide-react'

export type DashboardChartsData = {
  docStatus: { key: string; label: string; value: number }[]
  moduleVolume: { key: string; label: string; value: number }[]
  visits7Days: { day: string; lobby: number; security: number }[]
}

const STATUS_COLORS: Record<string, string> = {
  approved: '#0f5c43',
  pending: '#d97706',
  rejected: '#c94a38',
}

const MODULE_COLORS: Record<string, string> = {
  documents: '#0f3d33',
  photo: '#1f7a63',
  it: '#2e8b57',
  special: '#d97706',
  visits: '#5a8214',
}

export function DashboardChartsPanel({ charts }: { charts?: DashboardChartsData }) {
  if (!charts) return null

  const totalDocs = charts.docStatus.reduce((acc, item) => acc + item.value, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  const maxModule = Math.max(1, ...charts.moduleVolume.map((m) => m.value))
  const maxVisit = Math.max(1, ...charts.visits7Days.map((d) => Math.max(d.lobby, d.security)))

  return (
    <section aria-label="Visualisasi Analitik Dashboard ISMS" className="grid gap-4 lg:grid-cols-3">
      {/* 1. Donut Chart: Status Dokumen Terkendali */}
      <div className="flex flex-col rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
              <PieChart className="size-4 text-[color:var(--p-600)]" />
              Status Dokumen Terkendali
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Distribusi kepatuhan pengesahan E-Sign</p>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
            {totalDocs} dok
          </span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 sm:flex-row">
          <div className="relative flex size-36 shrink-0 items-center justify-center">
            <svg viewBox="0 0 140 140" className="size-full -rotate-90" role="img" aria-label="Donut chart status dokumen">
              <circle cx="70" cy="70" r={radius} fill="none" stroke="currentColor" strokeWidth="18" className="text-secondary" />
              {totalDocs > 0 &&
                charts.docStatus.map((item) => {
                  const pct = item.value / totalDocs
                  const dash = pct * circumference
                  const offset = -cumulative * circumference
                  cumulative += pct
                  if (item.value <= 0) return null
                  return (
                    <circle
                      key={item.key}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={STATUS_COLORS[item.key] ?? '#0f5c43'}
                      strokeWidth="18"
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={offset}
                    >
                      <title>{`${item.label}: ${item.value} (${Math.round(pct * 100)}%)`}</title>
                    </circle>
                  )
                })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-2xl font-bold leading-none text-foreground">{totalDocs}</span>
              <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Total</span>
            </div>
          </div>

          <ul className="w-full space-y-2 text-xs">
            {charts.docStatus.map((item) => {
              const pct = totalDocs > 0 ? Math.round((item.value / totalDocs) * 100) : 0
              return (
                <li key={item.key} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[item.key] ?? '#0f5c43' }} />
                    {item.label}
                  </span>
                  <span className="font-semibold text-foreground">
                    {item.value} <span className="font-normal text-muted-foreground">({pct}%)</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      {/* 2. Horizontal Bar Chart: Rekap Volume per Modul ISMS */}
      <div className="flex flex-col rounded-2xl border border-border bg-card p-5">
        <div className="mb-4">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
            <BarChart3 className="size-4 text-[color:var(--p-600)]" />
            Aktivitas per Modul ISMS
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Total arsip & transaksi operasional tercatat</p>
        </div>

        <div className="flex flex-1 flex-col justify-center space-y-3">
          {charts.moduleVolume.map((mod) => {
            const widthPct = Math.max(mod.value > 0 ? 8 : 0, Math.round((mod.value / maxModule) * 100))
            return (
              <div key={mod.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-foreground">{mod.label}</span>
                  <span className="font-mono font-semibold text-foreground">{mod.value}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${widthPct}%`, backgroundColor: MODULE_COLORS[mod.key] ?? '#0f3d33' }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 3. Grouped Vertical Bar Chart: Tren Kunjungan Tamu 7 Hari Terakhir */}
      <div className="flex flex-col rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
              <TrendingUp className="size-4 text-[color:var(--p-600)]" />
              Tren Kunjungan Tamu (7 Hari)
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Perbandingan Kiosk Lobby vs Pos Security</p>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-[#0f5c43]" />Lobby</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-[#84cc16]" />Security</span>
          </div>
        </div>

        <div className="flex flex-1 items-end justify-between gap-2 pt-4">
          {charts.visits7Days.map((d) => {
            const lobbyH = Math.round((d.lobby / maxVisit) * 100)
            const secH = Math.round((d.security / maxVisit) * 100)
            return (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-32 w-full items-end justify-center gap-1 rounded-lg bg-secondary/40 px-1 pt-2">
                  <div
                    className="w-2.5 rounded-t-sm bg-[#0f5c43] transition-all duration-500"
                    style={{ height: `${Math.max(d.lobby > 0 ? 10 : 3, lobbyH)}%` }}
                    title={`${d.day} · Lobby: ${d.lobby}`}
                  />
                  <div
                    className="w-2.5 rounded-t-sm bg-[#84cc16] transition-all duration-500"
                    style={{ height: `${Math.max(d.security > 0 ? 10 : 3, secH)}%` }}
                    title={`${d.day} · Pos Security: ${d.security}`}
                  />
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">{d.day}</span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
