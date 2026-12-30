# 03 — Kotak QR Presisi & Form Review Fleksibel

Status: Belum mulai
Prioritas: 3 (sedang)
Estimasi: 3–5 hari
Pemilik saran: B
Dependensi: tidak ada (bisa mulai tanpa data kating)

## Tujuan

1. QR e-sign selalu presisi: bentuk persegi, posisi pas di dalam kotak approval, teks/nomor barcode sesuai format asli, tidak meleset/ lonjong.
2. Form Review juga bisa diatur posisi QR-nya seperti Prosedur ("Atur Ulang Posisi QR").
3. Keterangan review panjang (baris bertambah, kotak approval turun) tidak membuat QR meleset atau halaman kurang.

## Kondisi sekarang (perlu diverifikasi)

- PDF: `lib/pdf-lib` + `pdfjs-dist`; QR di `lib/procedure-esign-pdf.ts`, `lib/esign-pdf.ts`, `lib/procedure-approval.ts`, `lib/auto-slots.ts`.
- Prosedur punya menu "Atur Ulang Posisi QR"; Form Review koordinatnya hardcoded.
- Bentuk kotak approval bervariasi (tabel, kotak paten, 2/3 kolom) → QR sering keluar kotak/melebar.
- Baris keterangan revisi panjang menggeser kotak approval ke bawah.

## Langkah

1. Reproduksi bug: upload prosedur + form review, approve, lihat PDF hasil; catat kasus kotak 2/3 kolom dan keterangan panjang.
2. Ganti penempatan QR dari koordinat hardcoded ke sistem slot relatif per halaman/dokumen (simpan koordinat relatif terhadap ukuran halaman + referensi halaman).
3. Paksa ukuran QR persegi (rasio 1:1), skala sesuai kotak, dan teks barcode mengikuti format asli.
4. Tambahkan UI atur posisi QR untuk Form Review (drag/geser + simpan), sama seperti Prosedur.
5. Tangani overflow: jika baris keterangan panjang, geser kotak approval secara terukur atau tambah halaman lanjutan; pastikan slot QR ikut menyesuaikan.
6. Tambah test unit untuk kalkulasi posisi/ukuran QR dan kasus overflow.
7. Uji dengan file A4 dan A3 nyata setelah contoh dari Mbak Admin diterima.

## Definisi selesai

- QR persegi presisi di kotak approval untuk 2/3/banyak kolom.
- Form Review punya pengaturan posisi QR yang tersimpan.
- Keterangan review panjang tidak membuat QR meleset/halaman terpotong.
- Test regresi (unit) ditambahkan dan lolos.

## Catatan

- Butuh contoh file nyata dari Mbak Admin untuk validasi akhir; pengembangan awal bisa pakai PDF buatan sendiri.
- Koordinat QR lama di DB harus tetap kompatibel (atau ada migrasi).

## Checkpoint

- [ ] Bug terreproduksi
- [ ] Penempatan QR berbasis slot relatif
- [ ] QR persegi + teks sesuai format
- [ ] UI atur posisi Form Review
- [ ] Overflow keterangan panjang
- [ ] Test regresi
- [ ] Verifikasi file nyata
- [ ] Commit + update `checkpoint.md`
