# Alur Pembelian Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Penerimaan Barang bisa langsung mencatat tagihan supplier (faktur otomatis), status "Belum/Sudah Ditagih" terlihat di daftar dan dasbor, dan form Faktur Pembelian menjelaskan dirinya sendiri.

**Architecture:** Migrasi `0022_purchase_flow.sql` menambah tiga kolom di `purchase_receipts` dan mengganti `submit_doc` / `cancel_doc` (salinan definisi **yang sedang berjalan di DB produksi**, ditambah cabang Pembelian). Tampilan memakai metadata `lib/doctypes.ts` yang sudah ada, ditambah properti `intro` dan filter status dari URL.

**Tech Stack:** Supabase Postgres 17 (plpgsql), Next.js 15 App Router, React 19, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-03-alur-pembelian-design.md`

## Global Constraints

- Status Penerimaan Barang: `Draft` → `Belum Ditagih` → `Sudah Ditagih`; `Dibatalkan` tetap. Status Retur Pembelian saat submit: `Selesai`.
- Faktur otomatis: hanya bila `invoice_received = true`; `bill_no` wajib; `due_date = coalesce(bill_due_date, posting_date + coalesce(suppliers.payment_terms_days, 0))`; `posting_date` = tanggal penerimaan; `remarks` = `'Otomatis dari ' || <no. penerimaan>`.
- Kegagalan faktur otomatis membatalkan seluruh submit penerimaan (satu transaksi).
- Tidak mengubah jurnal/stok/angka dokumen lama; hanya kolom `status` lama yang dipetakan ulang.
- Status dokumen di luar Pembelian tetap ("Submitted" untuk Mutasi Stok, Jurnal, Pembayaran, Retur Penjualan).
- `submit_doc` dan `cancel_doc` dibuat ulang dari `pg_get_functiondef` produksi, bukan dari file migrasi lama (produksi = sumber kebenaran).
- Teks pengantar Faktur Pembelian persis: "Catat di sini tagihan (nota/faktur) yang Anda terima dari supplier. Dokumen ini tidak dikirim ke siapa pun — isinya disalin dari nota supplier."
- Judul cetak Faktur Pembelian: `FAKTUR PEMBELIAN`.

## Review Focus

1. Pengguna role `gudang` (boleh submit Penerimaan, tidak boleh submit Faktur) mencentang "Nota ikut datang" → harus ditolak dengan pesan jelas dan penerimaan tetap Draft (Task 1 test 6).
2. Penerimaan yang sudah punya faktur manual Draft lalu disubmit dengan centang → tidak boleh tertagih dua kali; `submit_doc('purchase_invoices')` yang sudah ada menolak faktur kedua tersubmit (Task 1 test 7).
3. Faktur dibatalkan padahal masih ada faktur tersubmit lain untuk penerimaan yang sama → status tetap "Sudah Ditagih" (dicakup logika "tidak ada faktur tersubmit lain", Task 1 test 4).
4. Supplier tanpa `payment_terms_days` (NULL) → jatuh tempo = tanggal terima (Task 1 test 5).
5. Membuka `/app/purchase-receipt?status=Belum%20Ditagih` dari dasbor → daftar langsung terfilter (Task 2 manual check di Task 3).

---

### Task 1: Migrasi `0022_purchase_flow` + tes SQL

**Files:**
- Create: `supabase/migrations/0022_purchase_flow.sql`
- Create: `supabase/test/purchase_flow.sql`
- Modify (bila perlu untuk stub tes): `supabase/test/supabase_stub.sql`

**Interfaces:**
- Produces: kolom `purchase_receipts.invoice_received boolean not null default false`, `bill_no text`, `bill_due_date date`; fungsi `public._auto_invoice_from_receipt(p_pr uuid) returns uuid` (security definer, revoke dari public/anon/authenticated); `submit_doc` / `cancel_doc` baru; nilai status di atas.

- [ ] **Step 1: Tulis tes** `supabase/test/purchase_flow.sql` (admin, lalu user `gudang`), asumsi seed + data buatan tes (supplier dengan `payment_terms_days = 30`, supplier kedua dengan NULL, item stok, gudang). Assert:
  1. Penerimaan tanpa centang disubmit → `status = 'Belum Ditagih'`, tidak ada faktur.
  2. Penerimaan dengan centang, `bill_no = 'NOTA-77'`, tanpa `bill_due_date`, tanggal `2026-12-03`, supplier tempo 30 → tepat 1 faktur `docstatus = 1`, `bill_no = 'NOTA-77'`, `due_date = '2027-01-02'`, `grand_total` = grand_total penerimaan, `remarks like 'Otomatis dari %'`; penerimaan `status = 'Sudah Ditagih'`; ada `gl_entries` faktur.
  3. Centang tanpa `bill_no` → `submit_doc` raise dengan pesan mengandung `No. Nota Supplier`; penerimaan tetap `docstatus = 0`.
  4. `cancel_doc('purchase_invoices', <faktur test 2>)` → penerimaan kembali `'Belum Ditagih'`.
  5. Supplier tempo NULL, centang, tanpa `bill_due_date` → `due_date = posting_date`.
  6. Sebagai user role `gudang`: centang + `bill_no` → raise (izin Faktur), penerimaan tetap Draft dan tidak ada faktur baru.
  7. Faktur manual dari test 1 lewat `make_purchase_invoice` + `submit_doc` → penerimaan test 1 `'Sudah Ditagih'`.
  8. Retur pembelian yang disubmit → `status = 'Selesai'` (bila membuat retur dalam tes terlalu berat, cukup assert lewat `prosrc` bahwa cabang `purchase_returns` men-set `'Selesai'`).
- [ ] **Step 2: Jalankan untuk memastikan gagal.** Jalankan `node /home/claude/pgtest/run.mjs <stub> <migrations 00*> <seed> supabase/test/purchase_flow.sql`. Hasil yang diharapkan: FAIL pada kolom `invoice_received` yang belum ada.
- [ ] **Step 3: Tulis migrasi.**
  - `alter table purchase_receipts add column …` (3 kolom). Kolom ini ikut tertulis di audit dan ikut aturan `_guard_parent` yang sudah ada; tidak perlu policy baru.
  - `_auto_invoice_from_receipt(p_pr)`: insert faktur dari baris penerimaan (pola `make_purchase_invoice` + `bill_no`, `posting_date`, `due_date`, `remarks`), lalu `perform submit_doc('purchase_invoices', v_id)`, `return v_id`.
  - `submit_doc` = definisi produksi + (a) di awal cabang `purchase_receipts`: tolak bila `invoice_received` dan `bill_no` kosong; `v_status := 'Belum Ditagih'`; (b) cabang `purchase_returns`: `v_status := 'Selesai'`; (c) cabang `purchase_invoices` setelah update status: bila `purchase_receipt_id` → update penerimaan `status = 'Sudah Ditagih'`; (d) **setelah** `set_config('app.bypass','off')`: bila `purchase_receipts` dan `invoice_received` → `perform _auto_invoice_from_receipt(p_id)`.
  - `cancel_doc` = definisi produksi + setelah update `Dibatalkan`: bila `purchase_invoices` dan ada `purchase_receipt_id` dan tidak ada faktur `docstatus = 1` lain untuknya → penerimaan `status = 'Belum Ditagih'`.
  - Pemetaan data lama (Global Constraints).
- [ ] **Step 4: Jalankan tes lagi** (perintah sama, ditambah `numbering.sql`). Hasil yang diharapkan: kedua penanda lulus tercetak dan tidak ada FAIL.
- [ ] **Step 5: Commit**

### Task 2: Tampilan

**Files:**
- Modify: `lib/doctypes.ts` (interface `DocType` + `intro?: string`; field PR baru; PI: `intro`, urutan & label, `printTitle: "FAKTUR PEMBELIAN"`)
- Modify: `components/doc-form.tsx` (render `dt.intro` di bawah `PageHeader`; daftar status "masih dipakai" + `"Belum Ditagih", "Sudah Ditagih"`)
- Modify: `components/doc-list.tsx` (opsi status per doctype: `purchase_receipts` → `["Belum Ditagih","Sudah Ditagih"]`, `purchase_returns` → `["Selesai"]`; nilai awal filter dari `?status=` via `useSearchParams`)
- Modify: `lib/format.ts` (`statusColor`: `"Belum Ditagih"` → kelas oranye seperti "Belum Dibayar"; `"Sudah Ditagih"` → hijau seperti "Lunas")
- Modify: `components/dashboard-widgets.tsx` (`Attention`: baris "Penerimaan belum ditagih" — query `purchase_receipts` `status = 'Belum Ditagih'`, count + sum `grand_total`, tautan `/app/purchase-receipt?status=Belum%20Ditagih`)
- Test: `lib/format.test.mts` (node `--experimental-strip-types --test`, tanpa dependensi baru; hanya bila `lib/format.ts` bisa diimpor tanpa alias `@/`, kalau tidak, cek via `tsc` + build dan catat Ruling)

**Interfaces:**
- Consumes: nilai status & kolom dari Task 1.
- Field PR baru: `{ name: "invoice_received", label: "Nota/faktur supplier ikut datang", type: "check" }`, `{ name: "bill_no", label: "No. Nota Supplier", type: "data", dependsOn: d => !!d.invoice_received, required: true }`, `{ name: "bill_due_date", label: "Jatuh Tempo", type: "date", dependsOn: d => !!d.invoice_received }`, diletakkan setelah `supplier_delivery_note`. Keterangan harga & jatuh tempo (spec) ditampilkan — pakai mekanisme `help` per field bila ada, kalau tidak di `intro` PR.

- [ ] **Step 1: Tes** `statusColor("Belum Ditagih")` sama dengan `statusColor("Belum Dibayar")`, `statusColor("Sudah Ditagih")` sama dengan `statusColor("Lunas")`.
- [ ] **Step 2: Jalankan untuk memastikan gagal** (`node --experimental-strip-types --test lib/format.test.mts`).
- [ ] **Step 3: Implementasikan semua perubahan file di atas.**
- [ ] **Step 4: Jalankan pemeriksaan.** Tes node PASS; `npx tsc --noEmit` tanpa error; `next build` menghasilkan `Compiled successfully`.
- [ ] **Step 5: Commit**

### Task 3: Terapkan dan verifikasi

- [ ] **Step 1:** Terapkan migrasi 0022 ke DB produksi. Lalu pastikan sebaran status PR = {Draft: 1, Belum Ditagih: 8, Sudah Ditagih: 2} dan advisor keamanan tidak menunjukkan ERROR baru.
- [ ] **Step 2:** Uji di produksi dalam transaksi yang dibatalkan: buat penerimaan dengan centang lewat `make_purchase_receipt` dari PO uji (atau insert langsung), submit, lalu periksa faktur dan status, dan `raise` untuk rollback. Pastikan tidak ada data yang tertinggal.
- [ ] **Step 3:** Bundle → `D:\sja-erp` → push → pastikan Vercel men-deploy (atau Create Deployment manual).
- [ ] **Step 4:** Di aplikasi: form PR menampilkan centang dan isian muncul saat dicentang; daftar PR berstatus Belum/Sudah Ditagih; filter dari URL bekerja; form Faktur Pembelian menampilkan teks pengantar; dasbor menampilkan baris "Penerimaan belum ditagih".
- [ ] **Step 5:** PR-2026-00009 (Draft dobel): tanyakan pemilik dengan nama dokumen dan bahwa penghapusan permanen; hapus hanya setelah ia menjawab ya.
