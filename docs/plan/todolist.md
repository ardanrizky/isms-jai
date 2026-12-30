# To-Do List Pengerjaan ISMS JAI

Repo: `https://github.com/daniarpriambodo09/isms_jai`
Base URL: `/isms-jai` (dev `http://localhost:3009/isms-jai`)
Detail tiap task: lihat file `01`-`07` di folder ini.
Konsep navigasi (login -> beranda -> menu per role -> kiosk): lihat `konsep-navigasi-role.md`.

## Keputusan final (2026-12-30)

- Pos Security dan menu/setting "Pengaturan Pos" akan dihilangkan.
- Fungsi Pos Security digabungkan ke Admin Lobby.
- Admin Lobby di-rename menjadi **Security** (label final, bukan "Admin Security").
- Data kunjungan lama tetap utuh; jangan hapus tabel/migrasi lama.

## Urutan kerja (paling aman & mudah dulu)

Penomoran file = urutan eksekusi.

| # | Task | Risiko | Estimasi | Pemilik | Detail |
|---|---|---|---|---|---|
| 1 | Perbaikan login (1 form, auto-detect role, logout + tombol beranda kiosk) | Rendah | 1-2 hari | A | `01-perbaikan-login.md` |
| 2 | Rename Admin Lobby -> Security (setelah merge Pos Security) | Rendah | 0.5-1 hari | A | `02-rename-admin-lobby-security.md` |
| 3 | Kotak QR presisi + Form Review fleksibel | Sedang | 3-5 hari | B | `03-kotak-qr-dan-review.md` |
| 4 | Direct link folder/file (internal, bisa copy) | Sedang-rendah | 1-2 hari | A | `04-direct-link-folder-file.md` |
| 5 | Hapus Pos Security & Pengaturan Pos (fitur digabung ke Admin Lobby/Security) | Sedang-tinggi | 0.5-1 hari | A | `05-hapus-pos-security.md` |
| 6 | Akun per section + pre-registration tamu/vendor/affiliate | Tinggi | 4-7 hari | A+B | `06-akun-section-dan-tamu.md` |
| 7 | Approval e-sign dokumen section | Tinggi | 5-10 hari | B | `07-approval-esign-dokumen-section.md` |

## Pembagian 2 orang

**Orang A (UI/auth/alur ringan)**
- [ ] Task 1 - hapus tombol pilihan role di login, redirect otomatis sesuai role, perbaiki logout + tombol kembali ke beranda di login kiosk
- [ ] Task 2 - rename label Admin Lobby -> Security dan merge fungsi Pos Security
- [ ] Task 4 - URL readable per folder/file + tombol copy link (tetap perlu login)
- [ ] Task 5 - hapus menu & akses Pos Security dan Pengaturan Pos (jangan hapus data lama)
- [ ] Bantu UI form pre-registration tamu di task 6

**Orang B (PDF/backend/data)**
- [ ] Task 3 - QR persegi presisi di kotak approval, posisi QR Form Review bisa diatur, tangani keterangan review panjang/overflow
- [ ] Task 6 - schema + API akun per section & scoping akses tamu
- [ ] Task 7 - generalisasi mesin approval Prosedur untuk dokumen section (approver 2/3/banyak, A4/A3)

## To-do segera (sebelum mulai kode)

- [ ] Tunggu kating add collaborator di repo
- [ ] Buat branch sendiri: `randi/isms-dev`
- [ ] Baca `00-ringkasan-dan-cakupan.md`
- [ ] Jalankan app lokal: `npm install` -> `npm run dev` di folder `ISMS/` -> buka `http://localhost:3009/isms-jai`
- [ ] Coba alur sebagai admin & user (login, kunjungan, upload dokumen, approval)
- [ ] Susun timeline pengerjaan untuk Leader

## Menunggu dari pihak lain

- [ ] Daftar lengkap section yang dibuatkan akun (Leader/GSE): `PGA/IR`, `PGA/QSA`, `PGA/HR`, dll
- [ ] Standarisasi jumlah approver dokumen departemen (GSE)
- [ ] Contoh file dokumen: A4, A3, Masterlist, Department Profile, Risk Evaluation Sheet (Mbak Admin)
- [ ] Konsep QR/barcode tamu + batas tamu wajib diinput section (Pak Hayu)
- [ ] Setting email "Pak Tesu/Tetsu" di Standar ISMS (Mbak Admin)
- [ ] Keputusan role `it` dan `approver` tetap atau disederhanakan

## Keputusan yang sudah final

- Akun per **section** (contoh `PGA/IR`, `PGA/QSA`), dipegang orang per section.
- Form pre-registration diisi akun section masing-masing.
- Tipe tamu: **Visitor, Vendor, Affiliate** (3 opsi; affiliate tetap dicatat).
- Link file/folder untuk internal/admin, bukan publik.
- Base URL `/isms-jai`.
- Pos Security dan Pengaturan Pos dihapus; fungsinya digabung ke Admin Lobby; Admin Lobby di-rename menjadi **Security**.

## Aturan kerja

- Satu task selesai -> update `checkpoint.md` -> commit terpisah.
- Jangan commit `.env.local`, dump DB, `storage/`, atau data sensitif.
- Jalankan `npm test` dan `npm run build` sebelum PR.
- Semua detail teknis & checkpoint ada di file task masing-masing dan `checkpoint.md`.
