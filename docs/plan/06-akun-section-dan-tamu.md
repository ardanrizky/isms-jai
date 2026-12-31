# 06 — Akun per Section & Pre-Registration Tamu/Vendor/Affiliate

Status: Selesai (2026-12-31)
Prioritas: 6 (susah)
Estimasi: 4–7 hari
Pemilik saran: A+B (A untuk UI form, B untuk schema/API)
Dependensi: task 01 (login), task 02 (istilah security), task 05 (hapus Pos Security); keputusan barcode dari Pak Hayu
Acuan konsep: `konsep-navigasi-role.md` (menu section di navbar: Registrasi Tamu, Daftar Tamu Section, Dokumen Section)

## Tujuan

Setiap section/departemen (contoh `PGA/IR`, `PGA/QSA`, `PGA/HR`, dst.) punya akun sendiri (dipegang orang per section). Akun itu dipakai untuk:

1. Mengisi form registrasi tamu yang akan datang (pre-registration) — tipe **Visitor, Vendor, Affiliate** (3 opsi).
2. Data tamu jelas menunjuk section tujuan (mis. `PGA/IR`).
3. Akun **Security** (dulu Admin Lobby; Pos Security dihapus/digabung) bisa melihat **semua** daftar tamu pre-registration dari semua akun departemen dan mengecek/memverifikasi saat tamu datang, sehingga tidak menumpuk input manual di security.
4. Akun section juga menjadi tempat upload dokumen yang perlu di-approve atasan (detail di task `07`).

## Kondisi sekarang (perlu diverifikasi)

- Form/registrasi yang ada: `app/api/vendor-registrations/route.ts` (+ `scan`, `search`, `history`, `[id]`), halaman `app/admin-lobby/page.tsx` dan kiosk terkait.
- Tabel `vendor_registrations` sudah punya `stage` (`pending_approval`), `entry_at`, `exit_at`, jenis kartu + barcode, `created_by`, `entry_path`.
- Role di `lib/auth.ts`: belum ada role section/department; `admins` belum terhubung ke `sections`/`departments` secara eksplisit (perlu cek migrasi).
- Tabel `departments` dan `sections` sudah ada.

## Langkah

1. **Schema**: tambah relasi akun section → section/departemen (mis. kolom `section_id`/`department_id` di `admins` atau tabel relasi); tambah kolom section tujuan + tipe tamu (visitor/vendor/affiliate) + status pre-registration pada data kunjungan (atau tabel pre-registration yang terhubung).
2. **Role baru** mis. `section`: login lewat halaman login tunggal (task 01), hanya bisa akses data tamu section-nya sendiri.
3. **Form pre-registration**: adaptasi form kunjungan yang ada (Visitor/Vendor/Affiliate, perusahaan, nama-nama tamu, tanggal/jam janjian, PIC, keperluan, section tujuan). Diisi akun section.
4. **Scoping akses**: semua API kunjungan memfilter data sesuai section pemilik; Security/Lobby melihat semua dan bisa cari berdasarkan nama/perusahaan/tanggal.
5. **Alur kedatangan**: section input → Security cek daftar → tandai sudah datang/masuk → keluar (manfaatkan `entry_at`/`exit_at`/`stage`).
6. **UI Security**: daftar tamu pre-registration yang bisa dipanggil/dicari, tidak perlu input ulang (input manual tetap ada untuk tamu di luar pre-registration).
7. **QR/barcode tamu**: JANGAN dikunci dulu — konsep masih ditanyakan ke Pak Hayu. Siapkan desain agar QR bisa ditambah nanti.
8. **Seed/master**: daftar section final dari Leader/GSE; buat akun + panduan pembuatan akun.

## Keputusan yang sudah dikonfirmasi

- Akun per section: `PGA/IR`, `PGA/QSA`, dll (bukan satu akun per departemen PGA).
- Yang mengisi form = akun section itu sendiri.
- Tipe tamu: Visitor, Vendor, Affiliate (affiliate tetap tercatat walau di lapangan langsung ke Lobi).
- QR/barcode masih konsep, belum final.

## Definisi selesai

- Akun section bisa login dan hanya melihat/mengelola tamu section-nya.
- Form pre-registration 3 tipe tamu tersimpan dan tampil ke Security.
- Security bisa cari & verifikasi kedatangan tamu pre-registration.
- Data lama tetap aman; test & build lolos.

## Pertanyaan terbuka

- [ ] Daftar section final + siapa pemegang akun tiap section.
- [ ] Konsep QR/barcode tamu (Pak Hayu).
- [ ] Batas tamu wajib diinput section vs tetap diinput security (Pak Hayu).
- [ ] Format username/email akun section.

## Catatan implementasi (2026-12-31)

- Migrasi `db/migrations/0051_section_accounts_and_guest_scope.sql`:
  - role `section` di `admins`, kolom `department_id`, `section_id`, `guest_type` di `vendor_registrations`.
  - akun section dibuat otomatis untuk semua section yang ada, username `section.<dept-slug>.<section-slug>`, password awal `Section#2026`.
- Login: jenis akun `Departemen / Section` di halaman login, scope dept + section harus cocok dengan akun.
- Laman `/section` (role `section`): form pre-registrasi Visitor/Vendor/Affiliate + daftar tamu section sendiri (terfilter di API).
- API `/api/vendor-registrations`: role `section` hanya melihat dan membuat data untuk section-nya sendiri; data masuk `pending_approval` sehingga diverifikasi Security di `/security`.
- Security tetap melihat semua tamu, detail tamu menampilkan asal departemen/section dan tipe tamu.
- Kelola Admin mendukung pembuatan akun role Section (wajib pilih departemen + section).
- Dokumen section (task 07) dan QR/barcode tamu belum dikerjakan.
- Autocomplete tamu kiosk Security (2026-12-31): migrasi `0055_guest_directory.sql` menambah direktori `guest_companies` + `guest_people`, diisi awal dari kunjungan yang ada dan dijaga trigger INSERT/UPDATE pada `vendor_registrations`/`registration_ids`. DELETE pendaftaran tidak menghapus direktori, jadi saran perusahaan, tamu utama, dan rombongan tetap muncul walau data kunjungan dihapus lalu diinput ulang. API `/api/vendor-registrations/history` membaca gabungan data kunjungan aktif + direktori; batas hasil dinaikkan (company 500, tamu 100). Catatan: data yang sudah terhapus sebelum migrasi 0055 tidak bisa dipulihkan.
- Histori perusahaan multi-rombongan (2026-12-31): respons `history?company=` kini membawa `groups` (maks. 8 rombongan berbeda, terbaru dulu) selain `lastGuest`. Alert histori perusahaan menampilkan pilihan tiap rombongan lama + `Gunakan Tamu Sebelumnya` (tamu kunjungan terakhir, bisa satuan) + `Input Baru`. Jadi kunjungan satuan terakhir tidak menutupi rombongan lama perusahaan yang sama. PIC JAI tetap tidak ikut terisi otomatis.

## Checkpoint

- [x] Desain schema disetujui
- [x] Migrasi + role section
- [x] Form pre-registration (3 tipe)
- [x] Scoping API per section
- [x] UI Security cek kedatangan
- [x] Test & verifikasi
- [ ] Commit + update `checkpoint.md`
