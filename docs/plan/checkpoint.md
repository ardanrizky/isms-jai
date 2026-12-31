# Checkpoint Pengerjaan ISMS

Update file ini setiap task selesai atau ada perubahan status.

## Keputusan final (2026-12-30)

- Pos Security dan menu/setting "Pengaturan Pos" akan dihilangkan.
- Fungsi Pos Security digabungkan ke Admin Lobby.
- Admin Lobby di-rename menjadi **Security**.
- Label final: **Security** (bukan "Admin Security").
- Data kunjungan lama tetap utuh; jangan hapus tabel/migrasi lama.

## Daftar 13 item proyek (pembagian 2026-12-30)

Randi mengerjakan item 1-6. Ardan mengerjakan item 7-13.
Jangan eksekusi item lanjutan tanpa instruksi Randi.

| # | Item | Pemilik | Status | Catatan |
|---|---|---|---|---|
| 1 | Daftar Tamu Vendor: hapus batas rombongan, lebarkan form | Randi | Selesai | `5d3519d`, `fc02b0e` |
| 2 | Autocomplete histori tamu utama/rombongan/perusahaan + alert rombongan lama | Randi | Selesai | `0463314`, `92504a3`; alert semua perusahaan, autofill hanya jika ada rombongan, NIK ikut saat ganti nama |
| 3 | Peringatan data duplikat (nama/NIK/nomor unik) | Randi | Selesai | Peringatan duplikat di bawah data yang duplikat; tambah anggota & submit nonaktif saat duplikat; popup nomor unik muncul saat submit |
| 4 | Tanggal otomatis hari ini | Randi | Review | Prefill tanggal lokal hari ini di form Lobby & Security; pakai `Date` native (helper `todayVisitDate`), bisa diubah manual |
| 5 | Jenis kartu identitas tambahan (mis. ID Card Perusahaan) | Randi | Review | Opsi `Lainnya` untuk tamu tanpa KTP/SIM/Paspor; nomor bebas dan opsional, disimpan sebagai `Lainnya` / `Lainnya: ...`; tanpa migration |
| 6 | Hapus menu Panggil Record | Randi | Review | Tombol menu, dialog `CallRecordDialog`, dan mode `call` di scan API dihapus; menu Lobby kini 2 kolom |
| 7 | Navigasi pengambilan kartu ID: info jam masuk | Ardan | Belum diverifikasi | |
| 8 | Tabel riwayat scan kartu di bawah scan kartu | Ardan | Belum diverifikasi | Perlu keputusan sumber data tabel |
| 9 | Field nopol kendaraan opsional | Ardan | Belum diverifikasi | |
| 10 | Dropdown Tujuan & PIC + opsi Others | Ardan | Belum diverifikasi | Perlu sumber data awal pilihan |
| 11 | Kelola daftar PIC manual oleh Admin ISMS | Ardan | Belum diverifikasi | |
| 12 | Ganti istilah Admin Security -> Security + menu Daftarkan Supplier | Ardan | Belum diverifikasi | |
| 13 | Hapus bagian Lobby (Pendaftaran Lobby, Menunggu dari Security, Sedang Memakai Kartu Lobby, dll) | Ardan | Belum diverifikasi | |

## Status task

| # | Task | File | Status | Pemilik | Mulai | Selesai | Catatan |
|---|---|---|---|---|---|---|---|
| 1 | Perbaikan Login | `01-perbaikan-login.md` | Review | A | | | login dept/section, login gate, redirect tujuan, logout, dan alur kiosk selesai; menunggu verifikasi manual + commit |
| 2 | Rename Admin Lobby -> Security (merge Pos Security) | `02-rename-admin-lobby-security.md` | Review | A | | | `/security` aktif; route lama redirect; catatan krusial di `08-catatan-krusial-security-merge.md`; menunggu commit/verifikasi manual |
| 3 | Kotak QR & Form Review | `03-kotak-qr-dan-review.md` | Belum mulai | B | | | |
| 4 | Direct Link Folder/File | `04-direct-link-folder-file.md` | Belum mulai | A | | | |
| 5 | Hapus Pos Security & Pengaturan Pos | `05-hapus-pos-security.md` | Review | A | | | Pos Security & Pengaturan Pos dihapus; fungsi digabung ke Security; data lama utuh |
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
| 2026-12-31 | 2, 5 | `/security` aktif; hapus halaman/API Pos Security & Pengaturan Pos; redirect route lama; quick register Supplier; scan/return/approval terpadu; role lobby/security diarahkan ke Security; catatan krusial dibuat | - |
| 2026-12-31 | 6 | Role `section`, migrasi 0051 (akun per section + kolom dept/section/guest_type), laman `/section` (pre-registrasi Visitor/Vendor/Affiliate + daftar tamu section), scoping API per section, tampilan asal section di Security, opsi role Section di Kelola Admin | - |
| 2026-12-31 | 6 | Autocomplete kiosk Security berbasis direktori tamu (`0055_guest_directory.sql`): saran perusahaan/tamu/rombongan bertahan setelah pendaftaran dihapus | - |
| 2026-12-31 | 6 | Histori perusahaan menyimpan beberapa rombongan berbeda; alert menampilkan pilihan rombongan lama + tamu terakhir + input baru | - |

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
