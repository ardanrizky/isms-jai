# 01 — Perbaikan Tampilan Login & Auto-Detect Role

Status: Selesai
Prioritas: 1 (paling aman & mudah)
Estimasi: 1–2 hari (audit sudah dilakukan)
Pemilik saran: A
Dependensi: task 02/05 (daftar role final)
Acuan konsep: `konsep-navigasi-role.md` (login → beranda → menu per role → kiosk)

## Tujuan

Menyederhanakan halaman login: satu form username + password, sistem otomatis mendeteksi role akun dan mengarahkan ke halaman yang sesuai. Tombol pilihan role dihapus. Alur logout → login → beranda jelas dan tidak terkunci di halaman kiosk.

## Revisi scope (permintaan terbaru)

Fokus pertama: **tampilan login + keterhubungan akun dengan departemen/section**.

- Form login punya dua dropdown bersebelahan:
  - kiri **Departemen** (mis. PGA, FATP, dll)
  - kanan **Section** (opsi mengikuti departemen; mis. PGA → GAGS, PURCH, IR, dll)
- Di bawahnya baru input **Username Akun** dan **Kata Sandi (Password)**.
- Akun harus terhubung ke departemen/section. Jika pilihan dropdown tidak sesuai dengan data akun, login **ditolak** meskipun username + password benar.
- Validasi harus di server (bukan hanya UI). Pesan gagal dibuat generik agar tidak membocorkan akun.
- Data dropdown diambil dari master `departments` / `sections` (endpoint publik `/api/departments` sudah ada; DB lokal masih kosong).
- `admins` saat ini belum punya kolom departemen/section → perlu migrasi `admins.department_id` + `admins.section_id` (nullable, FK ke `departments`/`sections`).
- Perlu cara mengatur departemen/section pada akun (minimal di form `kelola-admin`; detail penuh bisa menyusul di task 06).
- Keputusan: **Opsi A** — dropdown Departemen punya opsi **"Pusat / Non-Departemen"** (section nonaktif) untuk akun pusat (`ism_admin`, `it`, `lobby`, `security`, `approver`). Akun pusat dicek `department_id IS NULL AND section_id IS NULL`; akun section wajib cocok dept + section.
- Rename **Admin Lobby → Security** (setelah merge Pos Security) tetap di task 02/05; tidak mengubah mekanisme login. Akun Security (role internal `lobby`) tetap akun pusat, login lewat "Pusat / Non-Departemen".
- Tahap ini dulu: tampilan login + validasi keterhubungan. Perbaikan logout, redirect beranda, dan kiosk tetap bagian task 01 namun dikerjakan setelah login disetujui.

## Kondisi sekarang

- `app/login/page.tsx` menampilkan tombol pilihan role (Admin ISMS, Admin IT, Admin Lobby, Admin Security, Approver) yang tidak mengikat.
- `app/api/auth/login/route.ts` sudah memeriksa username/password dan mengembalikan data admin + `role`.
- `context/AuthContext.tsx` menyimpan sesi di frontend.
- `next.config.ts` punya daftar path redirect.

## Temuan audit (login kacau)

1. **Logout kiosk tidak redirect** — `components/kiosk/LobbyView.tsx:1311` memanggil `logout()` yang hanya POST `/api/auth/logout` + set state `null` (`context/AuthContext.tsx`). URL tetap di `/admin-lobby`, lalu `app/admin-lobby/page.tsx` merender `KioskLoginForm` di URL yang sama. Login berikutnya langsung ke `LobbyView` lagi → selalu masuk form kedatangan tamu, tidak lewat beranda.
2. **Login kiosk tanpa tombol ke beranda** — `components/kiosk/KioskLoginForm.tsx` memanggil `AuthSplitLogin` tanpa `onBack`/`topRight`; hanya `/login` yang punya "Beranda Portal".
3. **Role kiosk dipaksa terkunci** — `components/portal-frame.tsx` (`KIOSK_ROUTES`) me-redirect `lobby`/`security` ke halaman kiosk dari URL apa pun, termasuk `/`, `/login`. Akun kiosk tidak bisa lihat beranda publik ISMS selama login.
4. **Role selector menyesatkan** — `components/auth-shell.tsx` masih render 5 tombol role; `app/api/auth/login/route.ts` punya `void expectedRole` (role pilihan diabaikan, role DB yang menang).
5. **Tujuan setelah login** — `app/login/page.tsx` `handleSuccess` memetakan `ism_admin → /dashboard-admin`, `lobby → /admin-lobby`, `security → /admin-pos-security`, `it → /kelola-izin-alat-it`, `approver → /persetujuan-saya` atau `/kelola-permintaan-foto-video`. Tidak ada opsi lewat beranda dulu.

## Langkah

0. **Tahap login dept/section (dikerjakan dulu):**
   - Migrasi `admins`: tambah `department_id` (FK `departments`) dan `section_id` (FK `sections`), nullable.
   - Form login (`auth-shell.tsx`): ganti tombol role dengan dropdown Departemen + Section yang saling terhubung, di atas input username/password.
   - API login: terima `departmentId` + `sectionId`, validasi section milik departemen, cocokkan dengan binding akun; tolak dengan pesan generik bila tidak cocok.
   - Form kelola akun: tambah pilihan Departemen + Section (opsional untuk akun pusat, wajib untuk akun section nanti).
   - Sediakan opsi untuk akun pusat/non-section (menunggu keputusan: "Pusat / Non-Departemen").
1. Hapus panel pilihan role di `app/login/page.tsx` / `components/auth-shell.tsx` (`accessSelector`); sisakan form username + password.
2. Tambah tombol "Kembali ke Beranda" (`onBack`/`topRight`) di `KioskLoginForm`, atau arahkan semua login (termasuk kiosk) ke `/login`.
3. Perbaiki logout:
   - `logout()` di `AuthContext` redirect ke `/` (atau `/login`).
   - Logout di `LobbyView`/`SecurityView`/navbar/approver diarahkan ke `/`.
4. Putuskan bersama Leader: role `lobby`/`security` tetap dikunci di halaman kiosk atau boleh lihat beranda publik. Jika boleh, longgarkan `KIOSK_ROUTES` confinement di `portal-frame.tsx`.
5. Setelah login sukses, arahkan ke beranda `/` dulu untuk semua role (beranda tetap publik, navbar memfilter menu sesuai role); redirect langsung ke halaman awal role (mis. `ism_admin → /dashboard-admin`, `section` task 06 → menu section) hanya jika Leader setuju opsi "Langsung ke dashboard".
6. Hapus parameter `expectedRole` yang tidak terpakai (opsional, sekalian rapi) atau dokumentasikan bahwa role selector sudah dihapus.
7. Pastikan login dengan akun role apa pun masuk ke halaman benar tanpa pilih tombol.
8. Tambahkan penanganan error yang jelas (kredensial salah, akun nonaktif).
9. Uji semua akun contoh di DB lokal: login, logout, login ulang, akses `/`, `/login`, halaman kiosk.

## Definisi selesai

- Halaman login hanya satu form; tidak ada tombol pilihan role.
- Role terdeteksi otomatis dari akun.
- Logout membawa keluar dari halaman kiosk (ke `/` atau `/login`), tidak nyangkut di form kedatangan tamu.
- Form login (termasuk kiosk) punya jalan kembali ke beranda.
- Login/logout semua role jalan, tidak ada redirect loop.
- Test & build lolos.

## Catatan

- Perlu keputusan role `it` dan `approver` tetap dipakai atau tidak (pertanyaan terbuka di `00`).
- Keputusan soal akses beranda untuk role kiosk (`lobby`/`security`) masuk catatan klarifikasi ke Leader.

## Checkpoint

- [x] Keputusan akun pusat/non-section: Opsi A ("Pusat / Non-Departemen")
- [x] Migrasi `admins.department_id` + `admins.section_id` (`0048_admin_department_section.sql`)
- [x] Dropdown Departemen + Section di form login
- [x] Validasi kecocokan akun ↔ departemen/section di server (`lib/login-scope.ts`)
- [x] Form kelola akun bisa atur departemen/section
- [x] UI tombol role dihapus
- [x] Tombol kembali ke beranda di login kiosk / halaman kiosk
- [x] Logout redirect benar (kiosk & navbar)
- [x] Konsep navigasi role (`konsep-navigasi-role.md`): semua role masuk beranda dulu, navbar filter menu, kiosk dari menu + tombol kembali ke beranda
- [x] Konsep akses beranda role kiosk
- [x] Redirect login kembali ke halaman tujuan atau beranda
- [x] Uji alur login/logout dan akses kiosk
- [x] Test & build
- [ ] Commit + update `checkpoint.md`
