# 05 - Hapus Pos Security & Pengaturan Pos

Status: Review (implementasi selesai di working tree; verifikasi test lulus, belum commit)
Prioritas: 5 (sudah ada keputusan final, tetap hati-hati dengan data lama)
Estimasi: 0.5-1 hari
Pemilik saran: A
Dependensi: task 02 (rename Admin Lobby -> Security dan merge fungsi Pos Security)

## Tujuan

Menghapus Pos Security dan menu/setting "Pengaturan Pos" sesuai keputusan final, setelah seluruh fungsi kiosk-nya digabungkan ke Admin Lobby yang di-rename menjadi "Security", tanpa merusak data kunjungan lama.

## Keputusan final (2026-12-30)

- Pos Security akan dihilangkan.
- Menu/setting "Pengaturan Pos" akan dihilangkan.
- Fungsi Pos Security digabungkan ke Admin Lobby.
- Admin Lobby di-rename menjadi **Security**.
- Data kunjungan lama tetap utuh; jangan hapus tabel/migrasi lama.

## Kondisi sekarang (perlu diverifikasi ulang)

- Role `security` masih ada di `lib/auth.ts`.
- Halaman `app/admin-pos-security/page.tsx`.
- Menu admin: `kelola-pos`, `kelola-kamera`, `kelola-izin-area-special`, `kelola-kamera`, `kiosk` terkait.
- API terkait: `app/api/kiosk-stations`, `camera-equipment`, `photo-id-equipment`, `special-area-requests`.
- Guard: `getKioskAdminFromRequest` / guard role security di `lib/auth.ts`.
- Data kunjungan lama ada di tabel `vendor_registrations`, `special_area_requests`, dll.

## Langkah

1. Inventarisasi semua referensi `security`, `admin-pos-security`, Pos Security, dan "Pengaturan Pos" di UI dan API.
2. Pastikan seluruh fungsi pendaftaran/kartu Pos Security sudah tersedia di halaman Security (dulu Admin Lobby), termasuk Visitor, Vendor, Supplier, Affiliate, approval, scan, dan pengembalian kartu.
3. Hapus menu "Pengaturan Pos"/"Pos Security" dari navigasi admin dan akses halaman Pos Security.
4. Arahkan route lama ke halaman Security atau 404 yang rapi.
5. Nonaktifkan akun/role `security` dari login atau petakan ke halaman Security (jangan hapus data lama).
6. Pastikan halaman/route lama tidak error.
7. Jalankan `npm test` + cek manual halaman admin lain.

## Definisi selesai

- Tidak ada menu/halaman "Pos Security" dan "Pengaturan Pos" di dashboard admin.
- Login/role security tidak bisa mengakses fitur yang sudah dihapus; diarahkan dengan aman bila perlu.
- Semua fungsi kiosk Pos Security tersedia di halaman Security (dulu Admin Lobby).
- Data kunjungan lama tetap utuh di database.
- Test dan build lolos.

## Catatan risiko

- Jangan hapus tabel/migrasi lama; cukup nonaktifkan di aplikasi.
- Role internal `lobby`/`security` ditangani hati-hati agar akun lama dan data kunjungan tetap aman.

## Checkpoint

- [x] Keputusan final: Pos Security + Pengaturan Pos dihapus, digabung ke Admin Lobby -> rename "Security"
- [x] Inventarisasi referensi selesai
- [x] Fungsi Pos Security tergabung di halaman Security
- [x] Menu & akses Pos Security/Pengaturan Pos dihapus/nonaktif
- [ ] Verifikasi manual
- [x] Test & build
- [ ] Commit + update `checkpoint.md`
