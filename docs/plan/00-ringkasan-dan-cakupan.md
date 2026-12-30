# 00 — Ringkasan & Cakupan Pengerjaan ISMS JAI

Status: Draft rencana (belum ada kode diubah)
Repo: `https://github.com/daniarpriambodo09/isms_jai`
Base URL app: `/isms-jai` (dev: `http://localhost:3009/isms-jai`)
Acuan: rekaman rapat Leader & Admin ISMS + catatan Randi

## Tujuan

Melanjutkan Web ISMS (Next.js 16 App Router + PostgreSQL + `storage/` lokal, self-hosted PM2) sesuai permintaan Leader dan Admin ISMS:

1. Approval e-sign QR presisi untuk Prosedur & Form Review, termasuk Form Review yang isinya panjang.
2. Penghapusan Pos Security & Pengaturan Pos, penggabungan fungsinya ke Admin Lobby, lalu rename Admin Lobby -> Security (keputusan final 2026-12-30).
3. Akun per section/departemen (`PGA/IR`, `PGA/QSA`, `PGA/HR`, ...) untuk registrasi tamu/vendor/affiliate dan upload dokumen + approval atasan.
5. Halaman login tunggal, role terdeteksi otomatis dari akun.
6. Direct link / URL readable per folder & file (internal, untuk memberi tahu admin).
7. Approval e-sign dokumen section (meniru alur Prosedur, approver dinamis).

## Aturan kerja

1. Tunggu akses kating → add collaborator di repo GitHub.
2. Baca `konsep-navigasi-role.md` — acuan alur login → beranda → menu per role → kiosk (tanpa kurungan).
2. Buat branch sendiri dengan nama: `randi/isms-dev` (atau `randi/<topik>` per task bila dibagi 2 orang).
3. Satu task = satu file `.md` di `docs/plan/`.
4. Sebelum eksekusi: baca file task, cek kode terkait, tulis langkah.
5. Setelah eksekusi: update bagian Checkpoint di file task + `checkpoint.md`, commit terpisah per task.
6. Jangan commit `.env.local`, dump DB, `storage/`, atau data sensitif. Repo publik.

## Urutan task (paling aman & mudah dulu)

Penomoran file = urutan eksekusi.

| # | File | Task | Risiko | Estimasi | Pemilik saran |
|---|---|---|---|---|---|
| 1 | `01-perbaikan-login.md` | Login tunggal, auto-detect role, logout + tombol beranda kiosk | Rendah — hanya UI/redirect, tidak sentuh data; dampak langsung terasa | 1–2 hari | A |
| 2 | `02-rename-admin-lobby-security.md` | Rename Admin Lobby -> Security (setelah merge Pos Security) | Rendah - ganti teks/role, reversible | 0.5-1 hari | A |
| 3 | `03-kotak-qr-dan-review.md` | Kotak QR presisi + Form Review fleksibel | Sedang — terisolasi di logika PDF, bisa diuji tanpa data kating | 3–5 hari | B |
| 4 | `04-direct-link-folder-file.md` | Direct link folder/file | Sedang–rendah — tambahan fitur, tidak mengubah alur lama | 1–2 hari | A |
| 5 | `05-hapus-pos-security.md` | Hapus Pos Security & Pengaturan Pos (fitur digabung ke Admin Lobby/Security) | Sedang-tinggi - hapus menu/akses, sentuh guard & data kunjungan lama; keputusan final sudah ada | 0.5-1 hari | A |
| 6 | `06-akun-section-dan-tamu.md` | Akun per section + pre-registration tamu/vendor/affiliate | Tinggi — schema baru, scoping akses, tunggu daftar section & keputusan Pak Hayu | 4–7 hari | A+B |
| 7 | `07-approval-esign-dokumen-section.md` | E-sign approval dokumen section | Tinggi — generalisasi mesin approval, butuh contoh file & approver dari GSE | 5–10 hari | B |

## Pembagian 2 orang (saran)

- **Orang A (UI/auth/alur ringan):** task `01` → `02` → `04` → `05`, lalu bantu UI form tamu di task `06`.
- **Orang B (PDF/backend/data):** task `03` dulu (tidak butuh data kating), lalu schema/API task `06`, lalu task `07`.
- Titik temu: task `06` butuh task `01` (login & role) dan keputusan nama dari task `02`; task `07` butuh task `06` + contoh file + daftar approver.

## Kondisi repo saat ini (referensi singkat)

- Role di `lib/auth.ts`: `ism_admin`, `it`, `lobby`, `security`, `approver`.
- Auth: JWT cookie `isms_admin_session` (default), password `bcryptjs`.
- Halaman terkait: `app/login/page.tsx`, `app/admin-lobby/page.tsx`, `app/admin-pos-security/page.tsx`, `app/dashboard-admin/`, `app/kelola-departemen/`.
- API terkait: `app/api/auth/*`, `app/api/vendor-registrations/*` (termasuk `scan`, `search`, `history`), `app/api/sections/*`, `app/api/departments/*`, `app/api/files/serve`, `app/api/prosedur-isms`, `app/api/form-review`.
- Mesin approval & PDF: `lib/procedure-approval.ts`, `lib/procedure-esign-pdf.ts`, `lib/esign-pdf.ts`, `lib/auto-slots.ts`, `lib/document-review.ts`, `lib/storage.ts`.
- Migrasi DB: `db/migrations/0001..0047`, otomatis jalan saat start (`instrumentation.ts`).
- Deploy: self-hosted PM2 (`isms-jai`, port 3009). Tidak untuk Vercel serverless.

## Pertanyaan terbuka / menunggu pihak lain

- [ ] Akses repo: tunggu kating add collaborator.
- [ ] Daftar lengkap section yang dibuatkan akun (dari Leader/GSE).
- [ ] Standarisasi jumlah approver dokumen departemen (dari GSE).
- [ ] Contoh file dokumen departemen: A4, A3, Masterlist, Department Profile, Risk Evaluation Sheet (dari Mbak Admin).
- [x] Konfirmasi rename/penghapusan: Pos Security & Pengaturan Pos dihapus, fungsinya digabung ke Admin Lobby, lalu Admin Lobby di-rename menjadi "Security".
- [ ] Konsep QR/barcode untuk tamu (tunggu Pak Hayu).
- [ ] Batas tamu yang wajib diinput section vs tetap diinput security (tunggu Pak Hayu).
- [ ] Role `it` dan `approver` tetap dipertahankan?
- [ ] Setting email "Pak Tesu/Tetsu" di Standar ISMS (terpotong di rekaman) — tanya Mbak Admin.
- [ ] Link file/folder hanya internal (perlu login), bukan publik — konfirmasi akhir.

## Delivrable untuk Leader (besok)

Dokumen step-by-step + timeline per task berdasarkan file di folder ini.

## Catatan operasional lokal

- DB lokal: PostgreSQL port `5433`, database `isms_jai` (lihat `ISMS/.env.local`, tidak di-commit).
- Admin lokal: username `admin` / `AdminLokal123!` (ganti bila perlu).
- Jalankan: `npm run dev` di `ISMS/` → `http://localhost:3009/isms-jai`.
- Test: `npm test`.
