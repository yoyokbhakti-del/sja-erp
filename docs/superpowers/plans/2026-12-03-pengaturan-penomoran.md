# Pengaturan Penomoran Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Format nomor dokumen bisa diatur per jenis dokumen dari menu Pengaturan → Penomoran Dokumen, dengan pengaturan awal `SO. 26120001`, `SJ. 26120001`, `INV. 26120001`, dan seterusnya.

**Architecture:** Tabel `numbering_settings` (satu baris per tabel dokumen) dibaca oleh trigger `set_doc_name()` yang sudah ada. Penghitung tetap di `naming_series`, tapi dengan kunci `<doctype>|<periode>`. Halaman Next.js `/numbering` membaca dan menyimpan pengaturan. Pratinjau dihitung di browser dengan fungsi TS yang mengikuti aturan SQL yang sama, ditambah angka penghitung dari RPC `numbering_counters`.

**Tech Stack:** Supabase Postgres 17 (plpgsql), Next.js 15 App Router, React 19, Tailwind 4, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-02-pengaturan-penomoran-design.md`

## Global Constraints

- Hanya dokumen baru yang terpengaruh. Kolom `name` dokumen lama tidak boleh diubah.
- Susunan: `prefix + separator + tahun + bulan + nomor urut`. Tahun `none|YY|YYYY`, bulan `none|MM`, **tanpa angka romawi**.
- Pemisah yang boleh: `''`, `' '`, `'-'`, `'/'`, `'.'`. Digit 3–8. Reset `never|yearly|monthly`.
- Tanggal acuan: `posting_date`, lalu `transaction_date`, lalu tanggal hari ini Asia/Jakarta.
- Kunci penghitung: `<doctype>|<YYMM>` (bulanan), `<doctype>|<YY>` (tahunan), `<doctype>|all` (tidak pernah). Awalan tidak ikut kunci.
- Nomor yang sudah dipakai di tabel itu dilewati.
- Ubah pengaturan: `has_perm('numbering','write')`. Baca: semua `authenticated`. Tidak ada akses `anon`.
- Panjang nomor maksimum 30 karakter. Awalan wajib diisi.
- `supabase/setup_all.sql` tidak diperbarui: isinya sudah tertinggal sejak migrasi 0017, jadi bukan sumber kebenaran lagi.
- Pratinjau di spec (`preview_doc_name`) diwujudkan sebagai RPC `numbering_counters()` + `formatDocName` di browser, supaya pratinjau langsung berubah sebelum disimpan dengan aturan yang sama.
- Seed: 14 baris sesuai tabel spec. Semuanya `separator=' '`, `YY`, `MM`, 4 digit, `monthly`.

## Review Focus

1. **Dua orang menyimpan bersamaan:** keduanya harus mendapat nomor berbeda. Ini dijamin oleh upsert atomik dan diuji dengan dua insert berturut-turut dalam satu transaksi (Task 1).
2. **Dokumen bertanggal bulan lalu dibuat hari ini:** harus memakai periode bulan dokumen (`2611`), bukan bulan ini (Task 1).
3. **Awalan diganti di tengah bulan:** nomor urut berlanjut, tidak kembali ke 0001 (Task 1).
4. **Nomor hasil susunan sudah dipakai:** misalnya format diubah lalu dikembalikan. Nomor itu harus dilewati, bukan menggagalkan penyimpanan (Task 1).
5. **Pengguna tanpa izin `numbering:write` mencoba menyimpan:** ditolak oleh RLS, dan halaman menampilkan mode baca saja (Task 1 untuk RLS, Task 3 untuk UI).

---

### Task 1: Migrasi database `0021_numbering_settings`

**Files:**
- Create: `supabase/migrations/0021_numbering_settings.sql`
- Create: `supabase/test/numbering.sql` (gaya psql seperti `supabase/test/accounting.sql`)

**Interfaces:**
- Produces:
  - tabel `public.numbering_settings(doctype text pk, prefix text not null, separator text not null default ' ', year_format text not null default 'YY', month_format text not null default 'MM', digits int not null default 4, reset text not null default 'monthly', updated_at timestamptz default now(), updated_by uuid default auth.uid())` dengan check constraint untuk nilai-nilai di Global Constraints, `doctype` dibatasi ke 14 tabel, dan `length(prefix) between 1 and 15`.
  - `public.format_doc_name(s public.numbering_settings, d date, n int) returns text` (immutable).
  - `public.numbering_period_key(s public.numbering_settings, d date) returns text`, menghasilkan `'2612'` / `'26'` / `'all'`.
  - `public.numbering_counters() returns table(doctype text, period text, current int)`: semua baris `naming_series` berkunci `<doctype>|…`, security definer, execute untuk `authenticated` saja.
  - `public.set_doc_name()` diganti. Bentuk trigger dan argumen prefix tetap, jadi tidak perlu membuat ulang trigger di 14 tabel.

- [ ] **Step 1: Tulis tes SQL** `supabase/test/numbering.sql`, dijalankan sesudah stub, migrasi, dan seed sebagai admin (lihat header `accounting.sql`). Tes ini memastikan:
  - `format_doc_name(row('sales_invoices','INV.',' ','YY','MM',4,'monthly',now(),null)::numbering_settings, '2026-12-03', 1) = 'INV. 26120001'`
  - YYYY tanpa bulan dan pemisah `-`: `('PO','-','YYYY','none',5)`, tanggal `2026-12-03`, n=7 → `'PO-202600007'`
  - `numbering_period_key` → `'2612'`, `'26'` (yearly), `'all'` (never)
  - Dua insert `sales_orders` bertanggal `2026-12-03` → `'SO. 26120001'` dan `'SO. 26120002'`
  - Insert `sales_orders` bertanggal `2026-11-20` → `'SO. 26110001'`
  - `update numbering_settings set prefix='PJ.' where doctype='sales_orders'`, lalu insert bertanggal Desember → `'PJ. 26120003'`
  - Kembalikan prefix ke `'SO.'`, sisipkan dokumen manual bernama `'SO. 26120004'`, lalu insert otomatis → `'SO. 26120005'`
  - Dokumen lama berawalan `SO-2026-` jumlahnya sama sebelum dan sesudah tes
  - Sebagai role `viewer`, `update numbering_settings …` mengubah 0 baris
  - `insert … prefix=''` ditolak oleh check constraint

- [ ] **Step 2: Jalankan tes sebelum migrasi untuk memastikan gagal.** Jalankan di Postgres lokal sekali pakai (PGlite lewat skrip Node di folder scratch, di luar repo) dengan memuat `supabase/test/supabase_stub.sql`, migrasi 0001–0020, lalu tes. Hasil yang diharapkan: error `function format_doc_name … does not exist`.

- [ ] **Step 3: Tulis migrasi.** Fungsi trigger baru `set_doc_name()`:
  - Kalau `new.name` sudah terisi → return.
  - Ambil `s` dari `numbering_settings` di mana `doctype = tg_table_name`. Kalau tidak ada → `new.name := next_name(tg_argv[0])` (perilaku lama).
  - `d := coalesce((to_jsonb(new)->>'posting_date')::date, (to_jsonb(new)->>'transaction_date')::date, (now() at time zone 'Asia/Jakarta')::date)`
  - Loop: upsert `naming_series(key = tg_table_name||'|'||numbering_period_key(s,d))` `returning current`, susun nama, lalu cek `exists` di `tg_table_name` dengan `execute format(...)`. Keluar dari loop kalau nama belum dipakai. Fungsi ini security definer dengan `set search_path = public`.
  - RLS dan policy mengikuti pola `0015_dm_layouts.sql`, tapi `read` memakai `using (true)` untuk `authenticated` dan izin tulis memakai `has_perm('numbering','write')`. Pasang juga audit trigger seperti tabel master (`audit_trigger`).
  - Seed 14 baris dengan `on conflict do nothing`.
  - `revoke execute … from public, anon` untuk semua fungsi baru, lalu `grant execute on function numbering_counters() to authenticated`.

- [ ] **Step 4: Jalankan tes lagi.** Perintahnya sama dengan Step 2. Hasil yang diharapkan: semua assert lolos tanpa error.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0021_numbering_settings.sql supabase/test/numbering.sql
git commit -m "Penomoran dokumen bisa diatur: tabel numbering_settings + trigger set_doc_name baru"
```

### Task 2: Fungsi format di sisi tampilan `lib/numbering.ts`

**Files:**
- Create: `lib/numbering.ts`
- Test: `lib/numbering.test.mts` (dijalankan dengan `node --experimental-strip-types --test`, tanpa dependensi baru)

**Interfaces:**
- Consumes: aturan susunan dari Task 1.
- Produces:
  - `export type NumberingCfg = { doctype: string; prefix: string; separator: string; year_format: "none" | "YY" | "YYYY"; month_format: "none" | "MM"; digits: number; reset: "never" | "yearly" | "monthly" }`
  - `export function formatDocName(cfg: NumberingCfg, d: Date, n: number): string`
  - `export function periodKey(cfg: NumberingCfg, d: Date): string`
  - `export const NUMBERING_DOCS: { doctype: string; label: string }[]`: 14 baris berurutan seperti tabel spec, dengan label dari `lib/doctypes.ts`.

- [ ] **Step 1: Tulis tes** yang memastikan kasus yang sama dengan dua assert format dan tiga assert periode di Task 1 Step 1 menghasilkan string yang sama persis.
- [ ] **Step 2: Jalankan tes untuk memastikan gagal.** Jalankan `node --experimental-strip-types --test lib/numbering.test.mts`. Hasil yang diharapkan: FAIL karena modul belum ada.
- [ ] **Step 3: Implementasikan.** Tahun dan bulan diambil dari komponen tanggal lokal (`getFullYear`, `getMonth`). Tanggal yang dikirim halaman sudah berupa hari ini di zona Jakarta.
- [ ] **Step 4: Jalankan tes lagi** dengan perintah yang sama. Hasil yang diharapkan: PASS. Lanjutkan dengan `npx tsc --noEmit` dan pastikan tidak ada error.
- [ ] **Step 5: Commit**

### Task 3: Halaman `/numbering` dan menu

**Files:**
- Create: `app/(app)/numbering/page.tsx`
- Modify: `lib/doctypes.ts` (grup `MODULES` "Pengaturan": `{ label: "Penomoran Dokumen", href: "/numbering", perm: "numbering" }`)
- Modify: `components/sidebar.tsx` (ikon `"/numbering": Hash` dari lucide-react)
- Modify: `lib/print-design.ts:576-577` (contoh `SO-2026-00001` → `SO. 26120001`, `DN-…` → `SJ. 26120001`, `PO-…` → `PO. 26120001`, `PR-…` → `PB. 26120001`)

**Interfaces:**
- Consumes: `NumberingCfg`, `formatDocName`, `periodKey`, `NUMBERING_DOCS` (Task 2); tabel `numbering_settings` dan RPC `numbering_counters` (Task 1); `usePerms().can("numbering","write")`; komponen `PageHeader`, `Card`, `Button`, `Input`, `Select`, `Alert` dari `components/ui`.

- [ ] **Step 1: Bangun halaman** sesuai sketsa spec:
  - Muat `numbering_settings` dan `numbering_counters()`.
  - Satu baris tabel per `NUMBERING_DOCS`, berisi isian awalan, pemisah, tahun, bulan, digit, dan "Mulai 1 lagi".
  - Label pemisah: "Tanpa", "Spasi", "-", "/", ".". Label reset: "Tidak pernah", "Tiap tahun", "Tiap bulan".
  - Kolom "Nomor berikutnya" = `formatDocName(cfg, hariIni, (counter[periodKey]||0)+1)`, dihitung ulang setiap isian berubah.
  - Tombol Simpan melakukan upsert untuk baris yang berubah, lalu memuat ulang.
  - Validasi: awalan kosong atau nomor lebih dari 30 karakter menampilkan `Alert` dan Simpan dinonaktifkan.
  - Tanpa izin `numbering:write`, semua isian disabled dan Simpan disembunyikan.
  - Sub-judul: "Format nomor untuk dokumen baru. Nomor lama tidak berubah."
- [ ] **Step 2: Jalankan pemeriksaan.** Perintah: `npx tsc --noEmit && NEXT_PUBLIC_SUPABASE_URL=https://klawvreeiytmkmlptjij.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy npx next build`. Hasil yang diharapkan: `Compiled successfully` dan rute `/numbering` muncul di daftar build.
- [ ] **Step 3: Commit**

### Task 4: Terapkan dan verifikasi

- [ ] **Step 1:** Terapkan migrasi 0021 ke project Supabase `sja-erp` (`apply_migration`). Lalu pastikan `select count(*) from numbering_settings` = 14 dan advisor keamanan tidak menunjukkan temuan baru level ERROR.
- [ ] **Step 2:** Bawa commit ke `D:\sja-erp`, push ke `main`, lalu pastikan Vercel men-deploy commit itu. Kalau deploy tidak muncul, jalankan Create Deployment manual.
- [ ] **Step 3:** Di aplikasi, pastikan menu Pengaturan → Penomoran Dokumen tampil dengan 14 baris dan pratinjau `SO. 2612…`, `SJ. 2612…`, `INV. 2612…`. Jangan membuat dokumen sungguhan. Nomor dokumen asli baru akan terlihat saat pemilik membuat SO berikutnya.
