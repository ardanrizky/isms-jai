# 02 — Rename Admin Lobby → Admin Security

Status: Belum mulai
Prioritas: 2 (mudah)
Estimasi: 0.5 hari
Pemilik saran: A
Dependensi: kejelasan istilah dari Leader (masih ditanyakan); koordinasi dengan task 05 (hapus Pos Security)

## Tujuan

Mengganti nama/label "Admin Lobby" menjadi "Admin Security" pada UI, menu, dan istilah terkait, sekaligus menegaskan bahwa Admin Lobby dan Pos Security isinya sama/redundant.

## Keputusan yang sudah dikonfirmasi

- Halaman **Admin Lobby** dan **Pos Security** isinya sama → Pos Security dihapus (lihat task `05-hapus-pos-security.md`).
- **Role `security` dihapus**; **role `lobby` dipertahankan** dan di-rename labelnya menjadi **Admin Security**.
- **Admin Security** (role internal `lobby`) = akun yang melihat **semua** hasil registrasi tamu dari semua akun departemen/section, untuk pengecekan/konfirmasi kedatangan.
- Akun departemen/section (`PGA/IR`, dll) = tempat registrasi tamu + upload dokumen yang perlu di-approve (task `06` & `07`).

## Kondisi sekarang (perlu diverifikasi)

- Halaman `app/admin-lobby/page.tsx` + menu navigasi.
- Role `lobby` di `lib/auth.ts`, guard kiosk, dan akun seed `lobby`/`security`.
- Teks "Lobby" tersebar di komponen, label role, email, dan halaman admin.
- Menu "Pos Security" dan menu "Pengaturan Pos Security" masih ada di dashboard admin.

## Langkah

1. Konfirmasi keputusan role: **role `security` dihapus**, **role `lobby` dipertahankan** dengan label UI "Admin Security".
2. Cari semua teks "Admin Lobby"/"Lobby" di `app/`, `components/`, `lib/` (UI, judul halaman, pesan, menu) → ubah label UI menjadi "Admin Security".
3. Hapus role `security` dari `lib/auth.ts` (`AdminRole`), guard, redirect login, menu admin, dan seed/akun terkait. Akun lama ber-role `security` jangan hilang: nonaktifkan atau pindahkan ke role `lobby` (Admin Security) lewat migrasi.
4. Hapus halaman/menu Pos Security dan menu "Pengaturan Pos Security" (koordinasi dengan task `05`), termasuk referensi `KIOSK_ROUTES.security`, `admin-pos-security`, dan `stations.security` di `app/admin-lobby/page.tsx`.
5. Pastikan fitur kunjungan (vendor/visitor/affiliate, scan, search, history) tetap berfungsi di halaman Admin Security.
6. Cek halaman login & dashboard setelah rename; `npm test` + `npm run build`.

## Definisi selesai

- Menu dan halaman menunjukkan "Admin Security" (role internal `lobby`).
- Tidak ada teks "Admin Lobby" yang tersisa di UI.
- Role `security` sudah dihapus; hanya ada satu role/halaman operasional kunjungan (tidak ada duplikat Lobby vs Pos Security).
- Admin Security bisa melihat semua registrasi tamu dari akun departemen.
- Alur kunjungan tetap jalan, test lolos.

## Catatan

- Halaman `app/admin-lobby/page.tsx` saat ini punya komentar/logika yang mengalihkan pendaftaran ke Pos Security (`stations.security`); logika ini harus disesuaikan ke arah Admin Security.
- Akun seed ber-role `security` (mis. `admin_possecurity`) jangan dihapus datanya; nonaktifkan atau migrasikan ke role `lobby`.

## Checkpoint

- [ ] Role `security` dihapus, role `lobby` dipertahankan
- [ ] Inventarisasi teks/role
- [ ] Rename UI → "Admin Security"
- [ ] Hapus referensi Pos Security (koordinasi task 05)
- [ ] Verifikasi alur kunjungan
- [ ] Test & build
- [ ] Commit + update `checkpoint.md`
