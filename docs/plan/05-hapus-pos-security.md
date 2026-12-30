# 05 — Hapus Menu/Setting Pos Security

Status: Belum mulai
Prioritas: 5 (butuh keputusan final)
Estimasi: 0.5–1 hari
Pemilik saran: A
Dependensi: keputusan final soal menu yang dihapus vs rename (lihat task 02)

## Tujuan

Menghapus fitur/menu Pos Security yang sudah tidak dipakai sesuai permintaan Leader/Admin ISMS, tanpa merusak data kunjungan lama. Pos Security dihapus karena isinya sama/redundant dengan Admin Lobby, yang di-rename menjadi Admin Security (task `02`).

## Keputusan yang sudah dikonfirmasi

- Admin Lobby dan Pos Security isinya sama → cukup satu halaman/role operasional: **Admin Security**.
- **Role `security` dihapus**, **role `lobby` dipertahankan** dengan label UI "Admin Security".
- Pos Security (halaman, menu, pengaturan) dihapus; fitur kunjungan difokuskan di Admin Security.
- Admin Security melihat semua hasil registrasi tamu dari akun departemen/section.

## Kondisi sekarang (perlu diverifikasi ulang)

- Role `security` masih ada di `lib/auth.ts`.
- Halaman `app/admin-pos-security/page.tsx`.
- Menu admin: `kelola-pos`, `kelola-kamera`, `kelola-izin-area-special`, `kelola-kamera`, `kiosk` terkait.
- API terkait: `app/api/kiosk-stations`, `camera-equipment`, `photo-id-equipment`, `special-area-requests`.
- Guard: `getKioskAdminFromRequest` / guard role security di `lib/auth.ts`.
- Data kunjungan lama ada di tabel `vendor_registrations`, `special_area_requests`, dll.

## Langkah

1. Inventarisasi semua referensi `security`, `admin-pos-security`, menu "Pengaturan Pos Security" di UI dan API.
2. Pastikan menu yang dihapus: halaman/menu Pos Security dan menu "Pengaturan Pos Security". Cek juga `kelola-pos` yang bisa mematikan station lobby/security.
3. Hapus menu + akses halaman Pos Security dari navigasi admin dan login pilihan role (koordinasi dengan task `02`).
4. Nonaktifkan akun/role security dari login (jangan hapus data lama; cukup blokir akses atau gabungkan ke role Admin Security).
5. Pastikan halaman/route lama tidak error (redirect atau 404 yang rapi).
6. Jalankan `npm test` + cek manual halaman admin lain.

## Definisi selesai

- Tidak ada menu "Pengaturan Pos Security" di dashboard admin.
- Login/role security tidak bisa akses fitur yang sudah dihapus.
- Data kunjungan lama tetap utuh di database.
- Test dan build lolos.

## Catatan risiko

- Jangan hapus tabel/migrasi lama; cukup nonaktifkan di aplikasi.
- Koordinasi dengan task 02 (rename Admin Lobby → Admin Security) agar hanya tersisa satu halaman/role operasional.
- Role `security` dihapus; role `lobby` dipertahankan sebagai Admin Security. Akun lama ber-role `security` dinonaktifkan atau dimigrasikan ke `lobby`, jangan dihapus datanya.

## Checkpoint

- [ ] Koordinasi dengan task 02 (rename Admin Lobby → Admin Security)
- [ ] Inventarisasi referensi selesai
- [ ] Menu & akses dihapus/nonaktif
- [ ] Verifikasi manual
- [ ] Test & build
- [ ] Commit + update `checkpoint.md`
