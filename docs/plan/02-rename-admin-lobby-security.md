# 02 - Rename Admin Lobby -> Security (setelah merge Pos Security)

Status: Review (implementasi selesai di working tree; verifikasi test lulus, belum commit)
Prioritas: 2 (mudah)
Estimasi: 0.5-1 hari
Pemilik saran: A
Dependensi: koordinasi dengan task 05 (hapus Pos Security dan Pengaturan Pos; fitur digabung ke Admin Lobby lalu di-rename menjadi "Security")

## Tujuan

Menghapus Pos Security dan Pengaturan Pos, menggabungkan fungsi pendaftaran tamu/kiosk-nya ke Admin Lobby, lalu mengganti nama halaman/label Admin Lobby menjadi **Security**.

## Keputusan final (2026-12-30)

- Pos Security akan dihilangkan.
- Menu/setting "Pengaturan Pos" akan dihilangkan.
- Fungsi Pos Security digabungkan ke Admin Lobby.
- Admin Lobby di-rename menjadi **Security**.
- Data kunjungan lama tetap utuh; jangan hapus tabel/migrasi lama.

## Kondisi sekarang (perlu diverifikasi)

- Halaman `app/admin-lobby/page.tsx` + menu navigasi.
- Halaman `app/admin-pos-security/page.tsx` dan menu Pengaturan Pos.
- Role `lobby` dan `security` di `lib/auth.ts`, guard kiosk, dan akun seed `lobby`/`security`.
- Teks "Lobby", "Pos Security", dan "Pengaturan Pos" tersebar di komponen, label role, email, dan halaman admin.

## Langkah

1. Inventarisasi menu, halaman, API, dan label UI untuk Admin Lobby, Pos Security, dan Pengaturan Pos.
2. Pastikan semua fungsi pendaftaran/kartu Pos Security sudah tersedia di halaman Admin Lobby (termasuk Visitor, Vendor, Supplier, Affiliate, approval, scan, dan pengembalian kartu).
3. Hapus halaman/menu Pos Security dan Pengaturan Pos dari navigasi, atau arahkan route lama ke halaman Security dengan rapi.
4. Rename label UI Admin Lobby menjadi "Security" pada menu, judul halaman, pesan, dan teks terkait.
5. Tangani role internal `lobby`/`security` dengan aman: akun lama tetap bisa dipetakan/diarahkan ke halaman Security; jangan hapus data lama.
6. Jaga supaya fitur kunjungan (vendor/visitor, scan, search, history) tetap berfungsi.
7. Cek halaman login, navigasi, dan alur kunjungan setelah rename.

## Definisi selesai

- Menu dan halaman menunjukkan "Security" (pengganti Admin Lobby).
- Pos Security dan Pengaturan Pos tidak lagi tersedia di navigasi/halaman aktif.
- Seluruh fungsi kiosk Pos Security sudah bisa dilakukan dari halaman Security.
- Data kunjungan lama tetap utuh.
- Alur kunjungan tetap jalan, test dan build lolos.

## Catatan

- Jangan hapus tabel/migrasi/data lama; cukup nonaktifkan atau arahkan route lama.
- Keputusan label final: **Security** (bukan "Admin Security").

## Checkpoint

- [x] Istilah dikonfirmasi: Pos Security + Pengaturan Pos dihapus, digabung ke Admin Lobby, rename menjadi "Security"
- [x] Inventarisasi teks/role/menu
- [x] Merge fungsi Pos Security ke Admin Lobby/Security
- [x] Hapus Pos Security dan Pengaturan Pos dari navigasi
- [x] Rename UI Admin Lobby -> Security
- [x] Tangani role/akun lama dengan aman
- [x] Verifikasi alur kunjungan
- [x] Test & build
- [ ] Commit + update `checkpoint.md`
