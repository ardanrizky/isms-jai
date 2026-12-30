# Konsep Navigasi: Portal, Kiosk, dan Role

Status: Rencana (dipakai sebagai acuan task 01 & 06)
Terkait: `01-perbaikan-login.md`, `02-rename-admin-lobby-security.md`, `06-akun-section-dan-tamu.md`

## Prinsip

- **Login = satu pintu, satu sesi, selalu lewat beranda.**
- **Beranda = pusat navigasi**; menu yang muncul berbeda per role akun.
- **Kiosk / halaman kunjungan = halaman biasa** yang dibuka dari menu navbar, punya jalan balik ke beranda. Bukan kurungan terpisah.
- **Role yang menentukan menu**, bukan tombol pilihan role di halaman login (tombol itu dihapus).

## Alur setelah login

Semua role:
1. Login di `/login` (satu form username + password, tanpa tombol pilih role).
2. Diarahkan ke beranda `/` — beranda tetap halaman publik (Home, Basic Policy, ISMS Standard, Edukasi, dll), tapi navbar menampilkan menu sesuai role akun.
3. Tidak langsung dilempar ke halaman kiosk. Opsional: admin bisa diberi pilihan "Langsung ke dashboard".
4. Logout dari mana pun → redirect ke beranda `/`, bukan tetap di URL kiosk/form login kiosk.

## Akun Security (dulu Admin Lobby; role `lobby`, role `security` dihapus)

Admin Lobby dan Pos Security isinya sama; role `security` dihapus dan Admin Lobby di-rename menjadi **Security** (role internal tetap `lobby`; lihat `02` & `05`).

- Login di `/login` → diarahkan ke beranda `/`.
- Pos Security dan Pengaturan Pos dihapus; seluruh fungsi kiosk digabung ke halaman Security.
- Navbar menampilkan menu khusus:
  - "Kunjungan / Daftarkan Tamu" (Visitor, Vendor, Supplier, Affiliate)
  - Daftar tamu hari ini **dari semua akun departemen/section**
  - Cek/konfirmasi kedatangan tamu pre-registration, scan kartu, dll
- Klik menu → masuk halaman kerja kiosk (tampilan penuh ala lobby/security).
- Di halaman kiosk ada tombol **"Kembali ke Beranda"** dan **"Logout"**.
- Logout → balik ke beranda `/`.

## Akun section/departemen (`PGA/IR`, `PGA/QSA`, ...)

- Login di `/login` yang sama → masuk beranda `/`.
- Navbar menampilkan menu:
  - "Registrasi Tamu" — input tamu/vendor/affiliate untuk section-nya
  - "Daftar Tamu Section"
  - "Dokumen Section" — upload + approval
- Form tamu section tersimpan dengan penanda section (mis. `PGA/IR`).
- Security bisa melihat daftar tamu pre-registration itu saat tamu datang (cek/konfirmasi kedatangan), tidak perlu input ulang.
- Section tetap bisa lihat beranda/Basic Policy, tapi tidak bisa lihat data section lain (filter di API, bukan cuma sembunyikan menu).

## Peta halaman awal & akses beranda

| Role | Halaman awal setelah login | Boleh beranda? |
|---|---|---|
| `ism_admin` | `/dashboard-admin` (atau `/` lalu menu) | Ya |
| `it` | `/kelola-izin-alat-it` (atau `/` lalu menu) | Ya |
| `approver` | `/persetujuan-saya` | Ya |
| `lobby`/`security` (kiosk) | `/` lalu buka menu kunjungan, atau halaman kunjungan | Ya |
| `section` (baru) | `/` lalu menu section | Ya |

Catatan: keputusan akhir apakah login langsung ke halaman awal role atau selalu ke `/` menunggu konfirmasi Leader; default rencana ini: selalu ke beranda `/`.

## Perubahan dari kode sekarang

- Hapus `KioskLoginForm` terpisah / arahkan semua login (termasuk kiosk) ke `/login`.
- Longgarkan `KIOSK_ROUTES` confinement di `portal-frame.tsx`: role kiosk tidak lagi dipaksa `router.replace` balik setiap kali ke `/`; cukup batasi menu adminnya ke halaman kunjungan.
- `logout()` redirect ke `/`.
- Hapus role selector di `auth-shell.tsx` dan parameter `expectedRole` yang tidak terpakai.
- Tambah navbar/header dengan tombol "Kembali ke Beranda" di halaman kiosk.
- Navbar memfilter menu berdasarkan role (termasuk role baru `section`).
- Kiosk tetap boleh punya mode "tampilan penuh" untuk perangkat bersama, keluar lewat Logout → beranda.
