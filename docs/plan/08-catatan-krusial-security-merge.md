# 08 - Catatan Krusial Merge Pos Security & Admin Lobby -> Security

Status: Review (implementasi selesai di working tree, belum di-commit)
Tanggal: 2026-12-31

## Ringkasan perubahan

- Pos Security dan menu/setting "Pengaturan Pos" dihapus dari aplikasi.
- Admin Lobby di-rename menjadi **Security**.
- Hanya ada satu halaman kiosk aktif: `/security` (render `LobbyView station="security"`).
- Route lama diarahkan lewat `LEGACY_REDIRECTS` di `next.config.ts`:
  - `/admin-lobby` -> `/security`
  - `/admin-pos-security` -> `/security`
  - `/kelola-pos` -> `/`
- Folder route lama dihapus: `app/admin-lobby`, `app/admin-pos-security`, `app/kelola-pos`.
- API setting pos lama dihapus: `app/api/kiosk-stations`, `lib/kiosk-stations.ts`, `components/kiosk/kiosk-stations-ui.tsx`.
- `components/kiosk/SecurityView.tsx` dihapus; seluruh fungsi kiosk memakai `LobbyView` di `/security`.

## Fungsi kiosk yang tetap tersedia di Security

- Quick register: Visitor, Vendor, Affiliate, **Supplier** (`Daftarkan Supplier` di samping `Daftarkan Affiliate`).
- Form Security (approval/pending) dan verifikasi KTP.
- Scan kartu masuk/keluar, termasuk pengembalian kartu Security, kartu kerja, dan kartu direct.
- Pengembalian Kartu ID (`ReturnCardDialog`) dengan kolom Supplier.
- Data kunjungan lama tetap dimuat dan ditampilkan; tidak ada tabel/migrasi/data yang dihapus.

## Perubahan API dan role

- `app/api/vendor-registrations/route.ts`: direct registration menerima `cardType: 'supplier'`; validasi range kartu Lobby dilewati untuk supplier dan untuk station `security`.
- `app/api/vendor-registrations/[id]/route.ts`: verifikasi KTP boleh dilakukan role `security`, `lobby`, dan `ism_admin`.
- `app/api/vendor-registrations/scan/route.ts`: station `security` menangani kartu Security, kartu kerja, kartu direct (termasuk supplier), dan rombongan; station legacy `lobby` tetap dipertahankan untuk kompatibilitas API.
- Role internal `lobby` dan `security` tidak dihapus; keduanya diarahkan ke `/security`, label UI menjadi **Security** (bukan "Admin Security").
- Hak akses `/security`: role `lobby`, `security`, dan `ism_admin`.

## Catatan data & migrasi

- Tabel dan data lama (`vendor_registrations`, `special_area_requests`, dll.) tidak diubah/dihapus.
- Migration `0050_guest_history_indexes.sql` ditambahkan untuk kebutuhan histori tamu.
- Nilai `registered_station`/`entry_path` lama tetap dipertahankan agar data historis tetap terbaca.

## Verifikasi

- `npx tsc --noEmit` lulus.
- `npm test -- --run` lulus (211 passed, 25 skipped).
- `docs/plan.zip` tetap untracked dan tidak boleh ikut commit.
