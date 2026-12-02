# Rancangan: Menu Pengaturan Penomoran

Tanggal: 2 Desember 2026 · Status: menunggu persetujuan pemilik

## Maksud

Pemilik ingin memakai format nomor dokumen sendiri, seperti yang bisa diatur di Accurate Online,
dan bisa mengubahnya sendiri dari aplikasi tanpa mengubah kode.

Format yang diminta (berlaku mulai sekarang):

| Dokumen | Contoh |
|---|---|
| Sales Order | `SO. 26120001` |
| Surat Jalan | `SJ. 26120001` |
| Invoice | `INV. 26120001` |

Pola: awalan + `". "` + tahun 2 digit + bulan 2 digit + nomor urut 4 digit.

## Tujuan

- Menu **Pengaturan → Penomoran**: satu baris per jenis dokumen, berisi awalan, pemisah, format tahun,
  format bulan, jumlah digit, dan kapan nomor kembali ke 1, plus pratinjau "Nomor berikutnya".
- Dokumen baru otomatis memakai format yang berlaku saat dokumen pertama kali disimpan.
- Pengaturan awal langsung diisi format di atas, dan dokumen lain mengikuti pola yang sama:

| Dokumen (tabel) | Awalan awal |
|---|---|
| Sales Order (`sales_orders`) | `SO.` |
| Surat Jalan (`delivery_notes`) | `SJ.` |
| Invoice (`sales_invoices`) | `INV.` |
| Retur Penjualan (`sales_returns`) | `RJ.` |
| Purchase Order (`purchase_orders`) | `PO.` |
| Penerimaan Barang (`purchase_receipts`) | `PB.` |
| Faktur Pembelian (`purchase_invoices`) | `FB.` |
| Retur Pembelian (`purchase_returns`) | `RB.` |
| Pembayaran (`payment_entries`) | `PAY.` |
| Jurnal Umum (`journal_entries`) | `JU.` |
| Mutasi Stok (`stock_entries`) | `MS.` |
| Stok Opname (`stock_reconciliations`) | `OPN.` |
| Formula / BOM (`boms`) | `BOM.` |
| Perintah Produksi (`work_orders`) | `WO.` |

Semua memakai pemisah spasi, tahun 2 digit, bulan 2 digit, 4 digit, dan nomor kembali ke 1 setiap bulan.

## Bukan tujuan

- Mengganti nomor dokumen lama. `SINV-2026-00046` dan sejenisnya tetap seperti semula.
- Banyak format untuk satu jenis dokumen (misalnya invoice tunai dan kredit), alias pendekatan C. Bisa ditambahkan nanti.
- Mengetik nomor dokumen secara manual di form.
- Kode master (CUS-0001, SUP-0001, FG-0001, dan sejenisnya), yang memakai mekanisme terpisah.
- Mengubah angka penghitung dari menu (misalnya "lanjutkan dari 0050").

## Anti-tujuan (gagal walaupun "jalan")

- Ada dua dokumen dengan nomor yang sama, atau penyimpanan gagal karena nomor ganda.
- Nomor dokumen lama berubah, atau cetakan lama tidak cocok lagi dengan aplikasi.
- Dua orang menyimpan bersamaan lalu mendapat nomor yang sama.

## Kondisi sekarang

- `naming_series(key, current)` menyimpan penghitung, misalnya `SINV-2026` = 46.
- `next_name(prefix)` menghasilkan `PREFIX-YYYY-00001` dari tahun saat ini.
- Trigger `set_doc_name()` (BEFORE INSERT, argumen = prefix) mengisi `name` kalau kosong, dan dipasang di 14 tabel lewat `_setup_doc`.
- Kolom `name` di ke-14 tabel sudah unik.

## Pendekatan yang dipertimbangkan

- **A. Satu format per jenis dokumen, diatur lewat isian terpisah (dipilih).** Mudah dipakai, tidak ada pola yang bisa salah ketik, dan cukup untuk format yang diminta. Bisa dikembangkan ke C tanpa membongkar ulang.
- B. Format ditulis sebagai pola (`SO. {YY}{MM}{####}`). Paling fleksibel, tapi rawan salah ketik bagi orang yang bukan pemrogram.
- C. Banyak format per jenis dokumen, dipilih di form (seperti Accurate). Paling lengkap, tapi menambah pilihan di setiap form dan belum dibutuhkan.

Pemilik memilih A.

## Rancangan

### Data

Tabel baru `numbering_settings`:

| Kolom | Isi |
|---|---|
| `doctype` (PK) | nama tabel dokumen, mis. `sales_invoices` |
| `prefix` | teks awalan, mis. `INV.` |
| `separator` | teks antara awalan dan bagian nomor: `''`, `' '`, `'-'`, `'/'`, `'.'` |
| `year_format` | `none` · `YY` · `YYYY` |
| `month_format` | `none` · `MM` · `ROMAN` (I–XII) |
| `digits` | 3–8 |
| `reset` | `never` · `yearly` · `monthly` |
| `updated_at`, `updated_by` | jejak perubahan (audit trigger seperti master lain) |

Susunan nomor: `prefix + separator + tahun + bulan + nomor urut`. Kalau bulan romawi, tahun dan bulan dipisah
garis miring supaya terbaca, mis. `INV/XII/26/0001`. Ini keputusan builder dan boleh diubah.

### Pembuat nomor

- `set_doc_name()` diganti supaya mencari baris `numbering_settings` untuk `tg_table_name`. Kalau tidak ada baris, perilaku lama (`next_name(prefix)`) dipakai.
- **Tanggal acuan = tanggal dokumen** (`posting_date` atau `transaction_date`). Kalau tidak ada, dipakai tanggal hari ini (zona Asia/Jakarta). Jadi invoice bertanggal November yang dibuat di Desember tetap bernomor `…2611xxxx`. *(Keputusan builder: sama dengan perilaku Accurate.)*
- **Kunci penghitung = jenis dokumen + periode**, bukan awalan. Contohnya `sales_invoices|2612` untuk reset bulanan, `sales_invoices|26` untuk reset tahunan, dan `sales_invoices|all` kalau tidak pernah reset. Mengganti awalan di tengah bulan tidak membuat nomor mulai dari 1 lagi, sehingga tidak bisa bentrok dengan nomor yang sudah keluar bulan itu.
- Penghitung dinaikkan dengan `insert … on conflict do update … returning`, sama dengan sekarang, sehingga aman kalau dua orang menyimpan bersamaan.
- Kalau nomor hasil susunan kebetulan sudah dipakai (misalnya format diubah bolak-balik), nomor itu dilewati dan penghitung naik lagi, seperti `next_code`.
- Penghitung lama (`SINV-2026`, dan sejenisnya) dibiarkan dan tidak dipakai lagi oleh dokumen yang punya pengaturan.
- Nomor diberikan saat dokumen pertama kali disimpan, termasuk saat masih Draft, sama seperti sekarang. Kalau tanggal Draft diubah sesudahnya, nomornya tetap. Draft yang dihapus meninggalkan celah nomor, juga sama seperti sekarang. *(Keputusan builder.)*
- "Amend / Duplikat" (`duplicate_doc`) sudah tidak menyalin `name`, jadi dokumen hasil duplikat otomatis mendapat nomor format baru.

### Pratinjau

Fungsi `preview_doc_name(doctype, tanggal)` menyusun nomor berikutnya dari pengaturan dan penghitung periode itu
tanpa menaikkan penghitung. Dipakai halaman pengaturan untuk "Nomor berikutnya". Karena hanya pratinjau,
nomor bisa bergeser kalau ada dokumen lain yang disimpan lebih dulu.

### Hak akses

- Baca: semua pengguna yang login (perlu untuk pratinjau).
- Ubah: izin dokumen baru `numbering` (`write`). Admin sudah memilikinya lewat `*`; role lain tidak.
- Fungsi pembuat nomor tetap tertutup untuk `anon`, sesuai migrasi 0019.

### Halaman

`/numbering`, didaftarkan di grup menu **Pengaturan** sebagai "Penomoran Dokumen".

```
Penomoran Dokumen                                        [Simpan]
Format nomor untuk dokumen baru. Nomor lama tidak berubah.

Dokumen            Awalan  Pemisah  Tahun  Bulan  Digit  Mulai 1 lagi   Nomor berikutnya
Sales Order        [SO.  ] [spasi▾] [YY ▾] [MM▾]  [4▾]   [Tiap bulan▾]  SO. 26120001
Surat Jalan        [SJ.  ] [spasi▾] [YY ▾] [MM▾]  [4▾]   [Tiap bulan▾]  SJ. 26120001
Invoice            [INV. ] …                                            INV. 26120001
…
```

- Pratinjau berubah langsung saat isian diubah, sebelum disimpan. Pratinjau di sisi tampilan dihitung dengan aturan yang sama, memakai angka penghitung periode berjalan.
- Tombol Simpan hanya aktif untuk pemilik izin `numbering:write`. Pengguna lain melihatnya dalam mode baca saja.
- Awalan wajib diisi. Panjang total nomor dibatasi 30 karakter.

### Migrasi data

Migrasi `0021_numbering_settings.sql` membuat tabel, fungsi, dan izin, lalu mengisi 14 baris pengaturan awal di atas.
Mulai saat itu, dokumen baru bernomor format baru. Dokumen lama tidak disentuh.

## Yang diserahkan ke builder

- Teks label, ikon menu, dan tata letak persis halaman, mengikuti gaya halaman Pengaturan yang ada.
- Bentuk persis gabungan bulan romawi.
- Contoh data pratinjau di `lib/print-design.ts` (`SO-2026-00001`, dan sejenisnya) diganti ke format baru supaya pratinjau Desain Cetakan sesuai.
- `supabase/setup_all.sql` (skrip pemasangan lengkap) ikut diperbarui kalau memang dirawat bersama migrasi.
- Tes: pembuatan nomor (format, reset bulanan dan tahunan, awalan diganti, lewati nomor terpakai), lalu uji di aplikasi bahwa SO dan Invoice baru bernomor `SO. 2612xxxx` / `INV. 2612xxxx`.
