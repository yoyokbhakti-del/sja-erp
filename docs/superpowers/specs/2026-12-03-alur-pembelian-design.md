# Rancangan: Merapikan Alur Pembelian (Penerimaan Barang → Faktur Pembelian)

Tanggal: 3 Desember 2026 · Status: menunggu persetujuan pemilik

## Maksud

Pemilik bingung saat mengisi Faktur Pembelian ("ditujukan untuk siapa?"). Akibatnya faktur jarang dibuat:
per 3 Des 2026 ada **8 Penerimaan Barang tersubmit tanpa faktur, total Rp 45.886.650**. Hutang Usaha di dasbor
dan Neraca jadi terlalu kecil, Umur Hutang kosong, dan pembayaran supplier tidak bisa dicocokkan ke tagihan.

Kondisi lapangan (dari pemilik): nota/faktur supplier **kadang datang bersama barang, kadang menyusul**.

## Tujuan

1. **Faktur Pembelian jelas maksudnya**: catatan tagihan yang *diterima* dari supplier, bukan surat yang dikirim.
2. **Nota ikut datang → cukup isi sekali** di Penerimaan Barang; faktur dibuat dan disubmit otomatis.
3. **Nota menyusul → kelihatan**: Penerimaan Barang berstatus "Belum Ditagih" sampai fakturnya dibuat, terlihat di daftar dan dasbor.
4. Status Pembelian berbahasa Indonesia (tidak ada lagi "Submitted" di Penerimaan Barang & Retur Pembelian).

## Bukan tujuan

- Mengubah cara hitung jurnal, stok, atau Hutang Usaha (sudah benar).
- Membuat faktur untuk 8 penerimaan lama secara otomatis — butuh nomor/tanggal/jatuh tempo dari nota asli; pemilik yang mengisi lewat tombol "Buat Faktur Pembelian" (item & harga terisi otomatis).
- Mengubah status dokumen di luar Pembelian (Mutasi Stok, Jurnal, Pembayaran, Retur Penjualan tetap seperti sekarang).
- Faktur untuk sebagian barang dari satu penerimaan, atau satu faktur untuk beberapa penerimaan.

## Anti-tujuan

- Penerimaan Barang tersubmit tapi faktur otomatisnya gagal diam-diam (hutang tidak tercatat tanpa ada yang tahu).
- Satu penerimaan tertagih dua kali.
- Penerimaan/faktur lama berubah angka atau jurnalnya.

## Pendekatan yang dipertimbangkan

- **A. Centang "Nota supplier ikut datang" di Penerimaan Barang → faktur otomatis dibuat & disubmit (dipilih pemilik).**
- B. Setiap penerimaan otomatis membuat Draft faktur — tetap dua langkah, Draft menumpuk.
- C. Tanpa otomatis, hanya form diperjelas + status — selalu dua dokumen, masih bergantung ingatan.

## Rancangan

### Data (migrasi `0022_purchase_flow.sql`)

Kolom baru `purchase_receipts`:

| Kolom | Isi |
|---|---|
| `invoice_received boolean not null default false` | "Nota/faktur supplier ikut datang" |
| `bill_no text` | No. nota/faktur supplier (wajib bila `invoice_received`) |
| `bill_due_date date` | Jatuh tempo; kosong → `posting_date + suppliers.payment_terms_days` (0 bila kosong) |

Status Penerimaan Barang (kolom `status` yang sudah ada):
- Draft → **"Belum Ditagih"** saat disubmit.
- **"Sudah Ditagih"** saat ada Faktur Pembelian tersubmit yang merujuknya; kembali "Belum Ditagih" bila faktur itu dibatalkan.
- "Dibatalkan" tetap.

Status Retur Pembelian saat disubmit: **"Selesai"** (sebelumnya "Submitted").

Data lama: `purchase_receipts` dengan status "Submitted" diubah menjadi "Sudah Ditagih" bila ada faktur tersubmit,
selain itu "Belum Ditagih". `purchase_returns` "Submitted" → "Selesai" (saat ini 0 baris). Angka dan jurnal tidak disentuh.

### Faktur otomatis (di `submit_doc`)

- Sebelum memproses Penerimaan Barang: bila `invoice_received` dan `bill_no` kosong → tolak dengan pesan
  "Isi No. Nota Supplier, atau hapus centang 'Nota supplier ikut datang'".
- Setelah Penerimaan Barang selesai disubmit (sesudah `app.bypass` dimatikan, masih dalam transaksi yang sama):
  bila `invoice_received` → buat Faktur Pembelian (isi seperti `make_purchase_invoice`, plus `bill_no`,
  `posting_date` = tanggal penerimaan, `due_date` sesuai aturan di atas, `remarks` "Otomatis dari <no. penerimaan>"),
  lalu panggil `submit_doc('purchase_invoices', id)`. Bila langkah ini gagal, **seluruh submit penerimaan dibatalkan**
  dengan pesan errornya — tidak ada penerimaan tanpa faktur yang lolos diam-diam.
- Harga di faktur otomatis = harga di baris Penerimaan Barang (yang terisi dari PO). Bila harga di nota supplier
  berbeda, harga di penerimaan dikoreksi sebelum submit — keterangan ini ditampilkan di bawah kotak centang.
- Izin: pengguna yang men-submit penerimaan dengan centang ini harus juga punya izin submit Faktur Pembelian
  (dicek oleh `submit_doc` yang dipanggil); pesan error menjelaskan bila tidak.

### Sinkron status

- `submit_doc('purchase_invoices')`: bila `purchase_receipt_id` terisi → status penerimaan "Sudah Ditagih".
- `cancel_doc('purchase_invoices')`: bila `purchase_receipt_id` terisi dan tidak ada faktur tersubmit lain → "Belum Ditagih".
- Fungsi lain di `submit_doc` / `cancel_doc` tidak berubah.

### Form & daftar

- **Penerimaan Barang**: kotak centang "Nota/faktur supplier ikut datang"; bila dicentang muncul "No. Nota Supplier"
  (wajib) dan "Jatuh Tempo" (opsional, keterangan: kosong = sesuai tempo supplier). Filter status daftar:
  Semua · Draft · Belum Ditagih · Sudah Ditagih · Dibatalkan.
- **Faktur Pembelian**: teks pengantar di atas form: *"Catat di sini tagihan (nota/faktur) yang Anda terima dari
  supplier. Dokumen ini tidak dikirim ke siapa pun — isinya disalin dari nota supplier."* Urutan isian: Supplier,
  No. Nota/Faktur Supplier, Tanggal Nota, Jatuh Tempo, Penerimaan Barang, lalu sisanya. Label "No. Invoice Supplier"
  → "No. Nota/Faktur Supplier". Judul cetak "PURCHASE INVOICE" → "FAKTUR PEMBELIAN".
- **Retur Pembelian**: filter status Semua · Draft · Selesai · Dibatalkan.
- `DocType` mendapat properti opsional `intro?: string`, ditampilkan di bawah judul form.
- Daftar status "masih dipakai" di `doc-form.tsx` (yang memutuskan dokumen boleh dihapus) ditambah "Belum Ditagih", "Sudah Ditagih".
- **Dasbor**: widget "Perlu Perhatian" menampilkan "Penerimaan belum ditagih" (jumlah dokumen + total nilai), mengarah ke daftar Penerimaan Barang terfilter "Belum Ditagih".

### Perapian data (perlu konfirmasi pemilik, bukan bagian otomatis)

- PR-2026-00009 (Draft, dobel untuk PO-2026-00007 yang sudah diterima lewat PR-2026-00010): dihapus hanya setelah pemilik setuju.

## Yang diserahkan ke builder

- Teks persis label dan pesan, mengikuti gaya bahasa aplikasi.
- Warna badge status baru (Belum Ditagih = kuning/oranye, Sudah Ditagih = hijau, Selesai = hijau), lewat `statusColor`.
- Tes SQL (gaya `supabase/test/numbering.sql`): submit penerimaan dengan centang → faktur tersubmit, hutang bertambah,
  status "Sudah Ditagih"; tanpa centang → "Belum Ditagih"; centang tanpa nomor nota → ditolak; batal faktur → kembali
  "Belum Ditagih"; jatuh tempo kosong → ikut tempo supplier; submit gagal di faktur → penerimaan tetap Draft.
