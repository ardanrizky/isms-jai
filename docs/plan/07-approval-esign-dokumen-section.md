# 07 — Approval E-Sign Dokumen Section

Status: Belum mulai
Prioritas: 7 (paling susah)
Estimasi: 5–10 hari
Pemilik saran: B
Dependensi: task 06 (akun section), task 03 (QR), contoh file Mbak Admin, daftar approver GSE

## Tujuan

Tiap section/departemen bisa meng-upload dokumennya sendiri (Department Profile, Risk Evaluation Sheet, Masterlist, form lain) dan dokumennya masuk alur approval digital E-Sign QR oleh atasan masing-masing.

## Kondisi sekarang (perlu diverifikasi)

- Halaman: `app/kelola-departemen/page.tsx`, `app/prosedur-isms`, `app/form-review-dokumen`, `app/pengesahan`, `app/kelola-pengesahan`.
- Mesin approval prosedur: `lib/procedure-approval.ts`, `lib/procedure-esign-pdf.ts`, `lib/esign-pdf.ts`, `lib/auto-slots.ts`, `lib/approver-auth.ts`, route `app/api/prosedur-isms`, `prosedur-approver-roles`, `my-approvals`.
- Format dokumen bervariasi: A4/A3, jumlah approver 2, 3, atau banyak, kotak approval berbeda-beda.
- Alur yang ada: upload PDF → isi metadata → pilih approver → email link → approver setujui/tolak → QR ditempel ke PDF.

## Langkah

1. Pelajari mesin approval Prosedur; identifikasi bagian yang bisa dipakai ulang (token, email, slot QR, PDF) vs yang spesifik prosedur.
2. **Schema**: dokumen section + rantai approver dinamis per dokumen (2/3/banyak, urutan + role/jabatan), versi/revisi, status approval.
3. **UI upload**: hanya akun section pemilik yang bisa upload dokumen miliknya; metadata (nama, nomor, revisi, tanggal efektif) sesuai kebutuhan.
4. **Konfigurasi approver**: pilih daftar approver sesuai struktur section/departemen (bisa banyak).
5. **Approval**: kirim email link ke approver, approver buka tanpa login admin (token), setujui/tolak, tanda tangan QR masuk kotak approval yang tepat (dukung A4/A3 dan kotak berbeda).
6. **Isolasi akses**: section hanya lihat dokumennya; atasan/approver lihat yang ditugaskan; admin ISMS tetap bisa memantau.
7. **Review berkala** (opsional/ikuti kebutuhan): status berlaku, tanggal efektif, revisi.
8. **Test**: unit + integrasi untuk alur approve/tolak dan penempatan QR.

## Definisi selesai

- Section bisa upload dokumen dan memilih approver atasan.
- Atasan menerima email, bisa approve/reject, QR e-sign menempel tepat di kotak approval (A4/A3).
- Dokumen dan status tercatat; akses sesuai section.
- Test & build lolos.

## Catatan

- Tunggu contoh file (A4, A3, Masterlist, Department Profile, Risk Evaluation Sheet) dan standarisasi jumlah approver dari GSE sebelum finalisasi.
- Manfaatkan hasil task 03 (slot QR relatif) agar QR tidak meleset.

## Checkpoint

- [ ] Analisis mesin approval Prosedur selesai
- [ ] Desain schema + role approver
- [ ] UI upload & konfigurasi approver
- [ ] Alur email + token + setujui/tolak
- [ ] Penempatan QR A4/A3
- [ ] Scoping akses section
- [ ] Test & verifikasi dengan file nyata
- [ ] Commit + update `checkpoint.md`
