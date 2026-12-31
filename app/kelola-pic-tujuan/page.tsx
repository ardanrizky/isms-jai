// app/kelola-pic-tujuan/page.tsx
// Admin ISMS master management for Security dropdown options (PIC JAI & Purpose).

'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, ClipboardList, Loader2, Pencil, Plus, Settings, Trash2, Users, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { API_BASE_PATH } from '@/lib/config'
import { AdminGate } from '@/components/admin-gate'
import { ConfirmDialog } from '@/components/confirm-dialog'
import type { KioskGuestOption, KioskOptionCategory } from '@/lib/kiosk-guest-options'

const inputClass =
  'h-10 min-w-0 flex-1 rounded-xl border border-input bg-card px-3.5 text-sm text-foreground outline-none transition focus:border-ring focus:ring-4 focus:ring-ring/15'

const TAB_META: Record<KioskOptionCategory, { title: string; itemLabel: string; placeholder: string; emptyText: string }> = {
  pic: {
    title: 'Daftar PIC JAI',
    itemLabel: 'PIC JAI',
    placeholder: 'Contoh: Pak Budi (IT) atau Bu Sari (PGA)',
    emptyText: 'Belum ada daftar PIC JAI. Tambahkan nama PIC yang sering ditemui tamu agar muncul di dropdown Security.',
  },
  purpose: {
    title: 'Daftar Tujuan Kunjungan',
    itemLabel: 'Tujuan Kunjungan',
    placeholder: 'Contoh: Audit Eksternal, Maintenance Mesin, Pengiriman Barang',
    emptyText: 'Belum ada daftar Tujuan Kunjungan. Tambahkan tujuan umum kunjungan agar muncul di dropdown Security.',
  },
}

export default function KelolaPicTujuanPage() {
  const { isLoggedIn, isLoading, adminUser } = useAuth()
  const [tab, setTab] = useState<KioskOptionCategory>('pic')
  const [pics, setPics] = useState<KioskGuestOption[]>([])
  const [purposes, setPurposes] = useState<KioskGuestOption[]>([])
  const [loading, setLoading] = useState(true)

  const [newLabel, setNewLabel] = useState('')
  const [adding, setAdding] = useState(false)

  const [editingId, setEditingId] = useState<number | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [pendingDelete, setPendingDelete] = useState<KioskGuestOption | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/kiosk-options`, { cache: 'no-store', credentials: 'include' })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.message ?? 'Gagal memuat data.')
      setPics(data?.pics ?? [])
      setPurposes(data?.purposes ?? [])
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat daftar PIC & Tujuan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isLoggedIn && adminUser?.role === 'ism_admin') {
      void load()
    }
  }, [isLoggedIn, adminUser, load])

  const switchTab = (next: KioskOptionCategory) => {
    setTab(next)
    setNewLabel('')
    setEditingId(null)
    setEditLabel('')
    setError(null)
    setNotice(null)
  }

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault()
    if (!newLabel.trim()) return
    setAdding(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/kiosk-options`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ category: tab, label: newLabel.trim() }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.message ?? 'Gagal menambahkan item.')
      setNewLabel('')
      setNotice(`${TAB_META[tab].itemLabel} "${data.option?.label ?? newLabel.trim()}" berhasil ditambahkan.`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menambahkan item.')
    } finally {
      setAdding(false)
    }
  }

  const startEdit = (item: KioskGuestOption) => {
    setEditingId(item.id)
    setEditLabel(item.label)
    setError(null)
    setNotice(null)
  }

  const saveEdit = async (id: number) => {
    if (!editLabel.trim()) return
    setSavingEdit(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/kiosk-options`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id, label: editLabel.trim() }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.message ?? 'Gagal memperbarui item.')
      setEditingId(null)
      setNotice(`${TAB_META[tab].itemLabel} berhasil diperbarui menjadi "${data.option?.label ?? editLabel.trim()}".`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memperbarui item.')
    } finally {
      setSavingEdit(false)
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setDeleting(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`${API_BASE_PATH}/api/kiosk-options?id=${pendingDelete.id}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.message ?? 'Gagal menghapus item.')
      setNotice(`${TAB_META[pendingDelete.category].itemLabel} "${pendingDelete.label}" telah dihapus.`)
      setPendingDelete(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus item.')
      setPendingDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  if (!isLoading && !isLoggedIn) return <AdminGate />
  if (!isLoading && adminUser && adminUser.role !== 'ism_admin') {
    return <AdminGate title="Akses terbatas" message="Halaman ini hanya untuk akun Admin ISMS." />
  }

  const activeItems = tab === 'pic' ? pics : purposes
  const meta = TAB_META[tab]

  return (
    <div className="flex flex-col gap-7">
      <header className="relative overflow-hidden rounded-3xl bg-primary px-6 py-7 text-primary-foreground shadow-xl shadow-primary/15 sm:px-8">
        <div className="absolute right-8 top-0 hidden h-full w-1/3 border-l border-primary-foreground/10 bg-[linear-gradient(135deg,transparent_25%,rgba(255,255,255,0.08)_25%,transparent_60%)] sm:block" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/15 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-foreground">
              <Settings className="size-3.5" /> Admin workspace
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Daftar PIC &amp; Tujuan Tamu</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-primary-foreground/75">
              Kelola pilihan dropdown <strong>PIC JAI yang Ditemui</strong> dan <strong>Tujuan Kunjungan</strong> pada form pendaftaran tamu Security. Opsi &quot;Others&quot; otomatis tersedia untuk pengisian manual.
            </p>
          </div>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary"><Users className="size-5" /></div>
          <div>
            <div className="text-2xl font-semibold tracking-tight text-foreground">{pics.length}</div>
            <div className="text-xs font-medium text-muted-foreground">Total Daftar PIC JAI</div>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="grid size-11 place-items-center rounded-2xl bg-accent/20 text-accent-foreground"><ClipboardList className="size-5" /></div>
          <div>
            <div className="text-2xl font-semibold tracking-tight text-foreground">{purposes.length}</div>
            <div className="text-xs font-medium text-muted-foreground">Total Daftar Tujuan Kunjungan</div>
          </div>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1 border-b border-border" role="tablist" aria-label="Kategori master tamu">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pic'}
          onClick={() => switchTab('pic')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
            tab === 'pic' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Users className="size-4" />
          <span>Daftar PIC JAI</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-foreground">{pics.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'purpose'}
          onClick={() => switchTab('purpose')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
            tab === 'purpose' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <ClipboardList className="size-4" />
          <span>Daftar Tujuan Kunjungan</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-foreground">{purposes.length}</span>
        </button>
      </div>

      <div className="rounded-3xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <p className="portal-eyebrow">{meta.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">Tambahkan, ubah, atau hapus item yang tampil di form registrasi Security.</p>

          <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              maxLength={150}
              placeholder={meta.placeholder}
              aria-label={`Tambah ${meta.itemLabel}`}
              className={inputClass}
            />
            <button
              type="submit"
              disabled={adding || !newLabel.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {adding ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Tambah {meta.itemLabel}
            </button>
          </form>

          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
              {notice}
            </p>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" /> Memuat daftar...
          </div>
        ) : activeItems.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">{meta.emptyText}</div>
        ) : (
          <ul className="divide-y divide-border">
            {activeItems.map((item) => {
              const isEditing = editingId === item.id
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-secondary/20">
                  {isEditing ? (
                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        maxLength={150}
                        autoFocus
                        aria-label={`Edit ${meta.itemLabel}`}
                        className={inputClass}
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingEdit || !editLabel.trim()}
                          onClick={() => void saveEdit(item.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
                        >
                          {savingEdit ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditingId(null); setEditLabel('') }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition hover:bg-secondary"
                        >
                          <X className="size-3.5" />
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">{item.label}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Edit ${item.label}`}
                          title="Edit"
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-secondary"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label={`Hapus ${item.label}`}
                          title="Hapus"
                          className="inline-flex items-center gap-1 rounded-lg border border-destructive/25 bg-destructive/5 px-2.5 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/15"
                        >
                          <Trash2 className="size-3.5" />
                          Hapus
                        </button>
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        title={`Hapus ${pendingDelete ? TAB_META[pendingDelete.category].itemLabel : 'item'}?`}
        message={`"${pendingDelete?.label ?? ''}" akan dihapus dari daftar dropdown Security. Data kunjungan lama yang sudah tersimpan tidak ikut terhapus.`}
        pending={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}

