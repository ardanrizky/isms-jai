# Checkpoint Pengerjaan ISMS

Update file ini setiap task selesai atau ada perubahan status.

## Keputusan final (2026-12-30)

- Pos Security dan menu/setting "Pengaturan Pos" akan dihilangkan.
- Fungsi Pos Security digabungkan ke Admin Lobby.
- Admin Lobby di-rename menjadi **Security**.
- Label final: **Security** (bukan "Admin Security").
- Data kunjungan lama tetap utuh; jangan hapus tabel/migrasi lama.

## Status task

| # | Task | File | Status | Pemilik | Mulai | Selesai | Catatan |
|---|---|---|---|---|---|---|---|
| 1 | Perbaikan Login | `01-perbaikan-login.md` | Review | A | | | login dept/section, login gate, redirect tujuan, logout, dan alur kiosk selesai; menunggu verifikasi manual + commit |
| 2 | Rename Admin Lobby -> Security (merge Pos Security) | `02-rename-admin-lobby-security.md` | Belum mulai | A | | | keputusan final sudah ada; eksekusi bersama task 05 |
| 3 | Kotak QR & Form Review | `03-kotak-qr-dan-review.md` | Belum mulai | B | | | |
| 4 | Direct Link Folder/File | `04-direct-link-folder-file.md` | Belum mulai | A | | | |
| 5 | Hapus Pos Security & Pengaturan Pos | `05-hapus-pos-security.md` | Belum mulai | A | | | keputusan final sudah ada; fitur digabung ke Admin Lobby lalu rename "Security" |
| 6 | Akun Section & Pre-Registration Tamu | `06-akun-section-dan-tamu.md` | Belum mulai | A+B | | | menunggu daftar section & keputusan Pak Hayu |
| 7 | Approval E-Sign Dokumen Section | `07-approval-esign-dokumen-section.md` | Belum mulai | B | | | menunggu contoh file & standarisasi approver |

Legenda status: `Belum mulai` -> `Dikerjakan` -> `Review` -> `Selesai` -> `Ditunda`

## Log progres

| Tanggal | Task | Perubahan | Commit |
|---|---|---|---|
| - | - | Dokumen rencana dibuat | - |
| 2026-12-30 | 1 | Login pakai dropdown Departemen + Section, binding akun ke dept/section, migrasi 0048, form kelola-admin | a864ac3 |
| 2026-12-30 | 1 | Beranda publik, login gate dengan `next`, kiosk memakai login utama, logout ke `/`, tombol Beranda kiosk, Next.js 16.5.3 | - |
| 2026-12-30 | 2, 5 | Keputusan final: Pos Security & Pengaturan Pos dihapus, fungsinya digabung ke Admin Lobby, lalu Admin Lobby di-rename menjadi "Security" | - |

## Branch & PR

- Branch utama kerja: `randi/isms-dev` (sesuaikan)
- PR ke `main` setelah task lolos test + review.

## Checklist rilis

- [ ] Semua task prioritas selesai
- [ ] `npm test` lolos
- [ ] `npm run build` sukses
- [ ] Migrasi DB jalan bersih di DB lokal
- [ ] Cek manual alur utama (login, kunjungan, dokumen, approval)
- [ ] Update catatan deploy untuk tim server
