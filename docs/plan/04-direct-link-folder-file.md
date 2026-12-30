# 04 — Direct Link Folder & File

Status: Belum mulai
Prioritas: 4 (sedang)
Estimasi: 1–2 hari
Pemilik saran: A
Dependensi: tidak ada

## Tujuan

Setiap folder dan file dokumen (mis. "Struktur Organisasi", "4. File Penting Jai") punya URL unik yang readable dan bisa di-copy untuk dibagikan ke admin (internal, tetap terproteksi login).

## Kondisi sekarang

- File disimpan di `storage/` dan diakses lewat `/api/files/serve`; bukan URL statis.
- Halaman dokumen: `app/kebijakan-dasar-ISMS`, `app/prosedur-isms`, `app/standard-isms-p14`, `app/working-standard`, `app/kelola-departemen`, `app/documents`, `app/form-review-dokumen`, dll.
- Belum ada URL per folder/file yang bisa di-copy dari tampilan.

## Langkah

1. Tentukan skema URL readable, mis. `/isms-jai/documents/<slug-folder>/<slug-file>` atau query `?folder=...&file=...` yang stabil.
2. Buat helper slug + resolusi path folder/file (handle spasi, karakter khusus, nama Indonesia).
3. Saat membuka folder/file via URL, halaman langsung menampilkan folder/file terkait (deep link).
4. Tambahkan tombol "Copy link" di tampilan folder dan file.
5. Pastikan link tetap lewat pengecekan auth/visibilitas (bukan membuka file internal ke publik).
6. Tangani URL lama/redirect bila ada.

## Definisi selesai

- Folder & file bisa dibuka langsung dari URL.
- Tombol copy link menghasilkan URL yang bisa ditempel ke Excel dan dibuka admin setelah login.
- Tidak membuka akses file internal ke publik.
- Test & build lolos.

## Catatan

- Link hanya untuk memberi tahu admin (internal), bukan untuk publik.
- Base URL app `/isms-jai`.

## Checkpoint

- [ ] Skema URL dipilih
- [ ] Deep link folder/file jalan
- [ ] Tombol copy link
- [ ] Cek auth/visibilitas
- [ ] Test & build
- [ ] Commit + update `checkpoint.md`
