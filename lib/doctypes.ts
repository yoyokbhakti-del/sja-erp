// =====================================================================
// Metadata DocType ala ERPNext. Menambah modul baru cukup:
//   1) buat tabel + panggil _setup_master / _setup_doc di migrasi SQL
//   2) daftarkan field-nya di sini -> list, form, filter otomatis jadi.
// =====================================================================

import type { LinkFilters } from "./link-filters";
import { localISO } from "@/lib/format";

export type FieldType =
  | "data" | "text" | "int" | "float" | "currency" | "percent"
  | "date" | "check" | "select" | "link";

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  options?: string[];          // untuk select
  link?: string;               // key doctype tujuan untuk link
  required?: boolean;
  readOnly?: boolean;          // dihitung sistem / diisi otomatis
  inList?: boolean;            // tampil sebagai kolom di list view
  default?: unknown | (() => unknown);
  section?: string;            // judul section baru dimulai di field ini
  width?: string;              // lebar kolom di tabel anak (tailwind)
  fetchFrom?: string;          // tabel anak: ambil nilai dari item saat item dipilih
  dependsOn?: (doc: Record<string, unknown>) => boolean;
  linkFilters?: LinkFilters;   // filter pilihan link: nilai tetap atau fungsi dari dokumen induk
  fetchOn?: string[];          // tabel anak: isi dari fetchFrom saat link ini dipilih (bawaan: item_id)
}

export interface ChildTable {
  table: string;
  label: string;
  fields: Field[];
}

export interface MakeAction {
  label: string;
  rpc: string;               // nama fungsi SQL, argumen tunggal p_xx
  arg: string;
  target: string;            // doctype hasil
  when?: (doc: Record<string, unknown>) => boolean;
}

export interface DocAction {
  label: string;
  rpc: string;               // fungsi SQL dengan satu argumen id dokumen (draft)
  arg: string;
  when?: (doc: Record<string, unknown>) => boolean;
}

type Row = Record<string, unknown>;

export interface DocType {
  key: string;               // nama tabel
  slug: string;              // url: /app/<slug>
  label: string;
  module: "Stok" | "Produksi" | "Pembelian" | "Penjualan" | "Akuntansi" | "Pengaturan";
  isMaster?: boolean;
  submittable?: boolean;
  titleField: string;        // kolom judul (name/code)
  subtitleField?: string;
  valueField?: string;       // kolom kunci untuk link (default id)
  linkLabel?: string[];      // kolom yang ditampilkan saat dipilih via link
  searchFields: string[];
  orderBy?: { column: string; ascending: boolean };
  fields: Field[];
  child?: ChildTable;
  makes?: MakeAction[];
  actions?: DocAction[];     // tombol khusus saat Draft
  listActions?: { label: string; rpc: string; confirm: string }[];   // tombol di halaman daftar (RPC tanpa argumen, hasil teks)
  liveTotals?: (doc: Row, rows: Row[]) => Row;   // total yang dihitung langsung di form
  printTitle?: string | ((doc: Row) => string);
  intro?: string;            // teks pengantar di atas form
  importable?: boolean;      // tombol Upload Excel di daftar
}

const today = () => localISO();

// ----------------------------- MASTER --------------------------------
const uoms: DocType = {
  key: "uoms", slug: "uom", label: "Satuan", module: "Pengaturan", isMaster: true,
  titleField: "code", subtitleField: "name", valueField: "code", linkLabel: ["code", "name"],
  searchFields: ["code", "name"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode", type: "data", required: true, inList: true },
    { name: "name", label: "Nama", type: "data", required: true, inList: true },
    { name: "whole_number", label: "Harus Bilangan Bulat", type: "check", inList: true },
  ],
};

const itemGroups: DocType = {
  key: "item_groups", slug: "item-group", label: "Grup Item", module: "Pengaturan", isMaster: true,
  titleField: "name", linkLabel: ["name"], searchFields: ["name"],
  orderBy: { column: "name", ascending: true },
  fields: [
    { name: "name", label: "Nama Grup", type: "data", required: true, inList: true },
    { name: "parent_id", label: "Induk", type: "link", link: "item_groups", inList: true },
  ],
};

const items: DocType = {
  key: "items", slug: "item", label: "Item", module: "Stok", isMaster: true,
  titleField: "code", subtitleField: "name", linkLabel: ["code", "name"],
  searchFields: ["code", "name"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode Item (otomatis)", type: "data", readOnly: true, inList: true },
    { name: "name", label: "Nama Item", type: "data", required: true, inList: true },
    { name: "item_group_id", label: "Grup Item", type: "link", link: "item_groups", inList: true },
    { name: "item_type", label: "Jenis", type: "select", required: true, inList: true, default: "Produk Jadi",
      options: ["Bahan Baku", "Bahan Kemas", "Produk Jadi", "Barang Dagang", "Jasa", "Lainnya"] },
    { name: "stock_uom", label: "Satuan Stok", type: "link", link: "uoms", required: true, inList: true },
    { name: "brand", label: "Merk", type: "data", inList: true },
    { name: "reg_number", label: "No. Registrasi Kementan", type: "data" },
    { name: "disabled", label: "Nonaktif", type: "check" },

    { name: "is_stock_item", label: "Item Stok (dihitung persediaannya)", type: "check", default: true, section: "Persediaan" },
    { name: "has_batch", label: "Pakai Nomor Batch", type: "check" },
    { name: "has_expiry", label: "Pakai Tanggal Kedaluwarsa", type: "check", dependsOn: (d) => !!d.has_batch },
    { name: "shelf_life_days", label: "Masa Simpan (hari)", type: "int", dependsOn: (d) => !!d.has_expiry },
    { name: "min_qty", label: "Titik Reorder (Qty Minimum)", type: "float" },

    { name: "standard_buying_rate", label: "Harga Beli Standar", type: "currency", section: "Harga" },
    { name: "standard_selling_rate", label: "Harga Jual Standar", type: "currency", inList: true },
    { name: "income_account_id", label: "Akun Pendapatan (kosong = default)", type: "link", link: "accounts", section: "Akuntansi",
      linkFilters: { root_type: "Pendapatan", is_group: false } },
    { name: "expense_account_id", label: "Akun Beban untuk item non-stok", type: "link", link: "accounts",
      linkFilters: { root_type: "Beban", is_group: false } },
    { name: "description", label: "Deskripsi", type: "text", section: "Keterangan" },
  ],
};

const warehouses: DocType = {
  key: "warehouses", slug: "warehouse", label: "Gudang", module: "Stok", isMaster: true,
  titleField: "code", subtitleField: "name", linkLabel: ["code", "name"],
  searchFields: ["code", "name"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode Gudang (otomatis)", type: "data", readOnly: true, inList: true },
    { name: "name", label: "Nama Gudang", type: "data", required: true, inList: true },
    { name: "warehouse_type", label: "Tipe", type: "select", inList: true, default: "Umum",
      options: ["Umum", "Karantina", "Bahan Baku", "Bahan Kemas", "Produk Jadi", "Reject", "Transit"] },
    { name: "disabled", label: "Nonaktif", type: "check", inList: true },
  ],
};

const suppliers: DocType = {
  key: "suppliers", slug: "supplier", label: "Supplier", module: "Pembelian", isMaster: true,
  titleField: "code", subtitleField: "name", linkLabel: ["code", "name"],
  searchFields: ["code", "name", "city"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode Supplier (otomatis)", type: "data", readOnly: true, inList: true },
    { name: "name", label: "Nama Supplier", type: "data", required: true, inList: true },
    { name: "supplier_group", label: "Grup", type: "select", options: ["Lokal", "Impor", "Jasa"], default: "Lokal", inList: true },
    { name: "is_approved", label: "Approved Vendor (CPOHB)", type: "check", inList: true },
    { name: "payment_terms_days", label: "Termin Bayar (hari)", type: "int", default: 30 },
    { name: "disabled", label: "Nonaktif", type: "check" },
    { name: "npwp", label: "NPWP", type: "data", section: "Kontak & Alamat" },
    { name: "contact_person", label: "Kontak", type: "data" },
    { name: "phone", label: "Telepon", type: "data" },
    { name: "email", label: "Email", type: "data" },
    { name: "city", label: "Kota", type: "data", inList: true },
    { name: "address", label: "Alamat", type: "text" },
  ],
};

const customers: DocType = {
  key: "customers", slug: "customer", label: "Customer", module: "Penjualan", isMaster: true, importable: true,
  titleField: "code", subtitleField: "name", linkLabel: ["code", "name"],
  searchFields: ["code", "name", "city"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode Customer (otomatis)", type: "data", readOnly: true, inList: true },
    { name: "name", label: "Nama Customer", type: "data", required: true, inList: true },
    { name: "customer_group", label: "Grup", type: "select", default: "Distributor", inList: true,
      options: ["Distributor", "Poultry Shop", "Peternak", "Tambak", "Pemerintah", "Lainnya"] },
    { name: "payment_terms_days", label: "Termin Bayar (hari)", type: "int", default: 30 },
    { name: "credit_limit", label: "Plafon Kredit (0 = tanpa batas)", type: "currency" },
    { name: "sales_person_id", label: "Tenaga Penjualan (bawaan)", type: "link", link: "sales_persons", inList: true, linkFilters: { disabled: false } },
    { name: "disabled", label: "Nonaktif", type: "check" },
    { name: "npwp", label: "NPWP", type: "data", section: "Kontak & Alamat" },
    { name: "contact_person", label: "Kontak", type: "data" },
    { name: "phone", label: "Telepon", type: "data" },
    { name: "email", label: "Email", type: "data" },
    { name: "city", label: "Kota", type: "data", inList: true },
    { name: "address", label: "Alamat", type: "text" },
  ],
};

const salesPersons: DocType = {
  key: "sales_persons", slug: "sales-person", label: "Tenaga Penjualan", module: "Penjualan", isMaster: true, importable: true,
  listActions: [{ label: "Isi sales transaksi lama", rpc: "fill_sales_person_from_customer",
    confirm: "Isi Tenaga Penjualan yang masih kosong di Sales Order, Surat Jalan, Faktur & Retur lama, mengikuti sales bawaan tiap Customer? Dokumen yang sudah punya sales tidak diubah." }],
  titleField: "code", subtitleField: "name", linkLabel: ["code", "name"],
  searchFields: ["code", "name", "area"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode (otomatis)", type: "data", readOnly: true, inList: true },
    { name: "name", label: "Nama", type: "data", required: true, inList: true },
    { name: "area", label: "Wilayah / Area", type: "data", inList: true },
    { name: "phone", label: "Telepon / WA", type: "data", inList: true },
    { name: "email", label: "Email", type: "data" },
    { name: "monthly_target", label: "Target Penjualan per Bulan (DPP)", type: "currency" },
    { name: "disabled", label: "Nonaktif", type: "check" },
  ],
};

const companies: DocType = {
  key: "companies", slug: "company", label: "Perusahaan", module: "Pengaturan", isMaster: true,
  titleField: "name", linkLabel: ["name"], searchFields: ["name"],
  fields: [
    { name: "name", label: "Nama Perusahaan", type: "data", required: true, inList: true },
    { name: "abbr", label: "Singkatan", type: "data", required: true, inList: true },
    { name: "npwp", label: "NPWP", type: "data" },
    { name: "phone", label: "Telepon", type: "data" },
    { name: "city", label: "Kota", type: "data", inList: true },
    { name: "default_ppn", label: "PPN Default (%)", type: "percent", default: 11 },
    { name: "books_start_date", label: "Tanggal Mulai Pembukuan", type: "date" },
    { name: "frozen_until", label: "Kunci Periode s/d Tanggal", type: "date" },
    { name: "print_name", label: "Nama di Kop Cetak (kosong = nama perusahaan)", type: "data", section: "Cetakan" },
    { name: "bank_name", label: "Bank (rekening pembayaran)", type: "data" },
    { name: "bank_account_name", label: "Atas Nama Rekening", type: "data" },
    { name: "bank_account_no", label: "No. Rekening", type: "data" },
    { name: "address", label: "Alamat", type: "text" },
  ],
};

// --------------------------- TRANSAKSI --------------------------------
const hasPpn = (d: Row) => Number(d.ppn_percent ?? 0) > 0;
const tradeTotals = (): Field[] => [
  { name: "ppn_percent", label: "PPN (%)", type: "percent", default: 0, section: "Total" },
  { name: "total_qty", label: "Total Qty", type: "float", readOnly: true },
  { name: "net_total", label: "Total Sebelum Pajak", type: "currency", readOnly: true, dependsOn: hasPpn },
  { name: "tax_amount", label: "PPN", type: "currency", readOnly: true, dependsOn: hasPpn },
  { name: "grand_total", label: "Total Akhir", type: "currency", readOnly: true, inList: true },
];

const docHeader = (): Field[] => [
  { name: "name", label: "No. Dokumen", type: "data", readOnly: true, inList: true },
  { name: "status", label: "Status", type: "data", readOnly: true, inList: true },
];

const stockEntries: DocType = {
  key: "stock_entries", slug: "stock-entry", label: "Mutasi Stok", module: "Stok", submittable: true,
  titleField: "name", subtitleField: "purpose", searchFields: ["name", "remarks"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "BUKTI MUTASI STOK",
  fields: [
    ...docHeader(),
    { name: "purpose", label: "Tujuan", type: "select", required: true, inList: true, default: "Penerimaan Material",
      options: ["Penerimaan Material", "Pengeluaran Material", "Transfer Material"] },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "from_warehouse_id", label: "Gudang Asal (default)", type: "link", link: "warehouses",
      dependsOn: (d) => d.purpose !== "Penerimaan Material" },
    { name: "to_warehouse_id", label: "Gudang Tujuan (default)", type: "link", link: "warehouses",
      dependsOn: (d) => d.purpose !== "Pengeluaran Material" },
    { name: "total_amount", label: "Total Nilai", type: "currency", readOnly: true, inList: true },
    { name: "is_opening", label: "Saldo Awal Persediaan", type: "check", dependsOn: (d) => d.purpose === "Penerimaan Material" },
    { name: "difference_account_id", label: "Akun Lawan (kosong = Penyesuaian Persediaan)", type: "link", link: "accounts",
      dependsOn: (d) => d.purpose !== "Transfer Material" && !d.is_opening },
    { name: "remarks", label: "Keterangan", type: "text" },
  ],
  child: {
    table: "stock_entry_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-56" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "s_warehouse_id", label: "Gdg Asal", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "t_warehouse_id", label: "Gdg Tujuan", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "batch_no", label: "No. Batch", type: "data", width: "w-32" },
      { name: "expiry_date", label: "Exp.", type: "date", width: "w-36" },
      { name: "basic_rate", label: "Harga", type: "currency", width: "w-32", fetchFrom: "standard_buying_rate" },
      { name: "batch_allocation", label: "Alokasi Batch", type: "data", readOnly: true },
    ],
  },
};

const purchaseOrders: DocType = {
  key: "purchase_orders", slug: "purchase-order", label: "Purchase Order", module: "Pembelian", submittable: true,
  titleField: "name", subtitleField: "supplier_id", searchFields: ["name", "remarks"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "PURCHASE ORDER",
  fields: [
    ...docHeader(),
    { name: "supplier_id", label: "Supplier", type: "link", link: "suppliers", required: true, inList: true },
    { name: "transaction_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "schedule_date", label: "Tgl. Dibutuhkan", type: "date" },
    { name: "set_warehouse_id", label: "Gudang Tujuan", type: "link", link: "warehouses" },
    { name: "per_received", dependsOn: (d) => !!d.id, label: "% Diterima", type: "percent", readOnly: true, inList: true },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
  ],
  child: {
    table: "purchase_order_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-36", fetchFrom: "standard_buying_rate" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-36" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "received_qty", label: "Diterima", type: "float", readOnly: true, width: "w-24" },
    ],
  },
  makes: [{ label: "Penerimaan Barang", rpc: "make_purchase_receipt", arg: "p_po", target: "purchase_receipts",
            when: (d) => Number(d.per_received) < 100 }],
};

const purchaseReceipts: DocType = {
  key: "purchase_receipts", slug: "purchase-receipt", label: "Penerimaan Barang", module: "Pembelian", submittable: true,
  titleField: "name", subtitleField: "supplier_id", searchFields: ["name", "supplier_delivery_note"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "BUKTI PENERIMAAN BARANG",
  intro: "Centang \"Nota/faktur supplier ikut datang\" bila nota supplier diterima bersama barang: Faktur Pembelian dibuat otomatis saat disubmit, dengan harga dari baris di bawah (sesuaikan dulu bila harga di nota berbeda). Bila nota menyusul, penerimaan ini berstatus Belum Ditagih sampai fakturnya dibuat.",
  fields: [
    ...docHeader(),
    { name: "supplier_id", label: "Supplier", type: "link", link: "suppliers", required: true, inList: true },
    { name: "posting_date", label: "Tanggal Terima", type: "date", required: true, inList: true, default: today },
    { name: "supplier_delivery_note", label: "No. Surat Jalan Supplier", type: "data" },
    { name: "invoice_received", label: "Nota/faktur supplier ikut datang", type: "check" },
    { name: "bill_no", label: "No. Nota Supplier", type: "data", required: true, dependsOn: (d) => !!d.invoice_received },
    { name: "bill_due_date", label: "Jatuh Tempo (kosong = sesuai tempo supplier)", type: "date", dependsOn: (d) => !!d.invoice_received },
    { name: "purchase_order_id", label: "Purchase Order", type: "link", link: "purchase_orders", readOnly: true, inList: true },
    { name: "set_warehouse_id", label: "Gudang Terima", type: "link", link: "warehouses" },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
  ],
  child: {
    table: "purchase_receipt_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-56" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-32", fetchFrom: "standard_buying_rate" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-32" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "batch_no", label: "No. Batch", type: "data", width: "w-32" },
      { name: "mfg_date", label: "Tgl. Produksi", type: "date", width: "w-36" },
      { name: "expiry_date", label: "Exp.", type: "date", width: "w-36" },
      { name: "po_item_id", label: "", type: "data", readOnly: true, width: "hidden" },
    ],
  },
  makes: [{ label: "Faktur Pembelian", rpc: "make_purchase_invoice", arg: "p_pr", target: "purchase_invoices" }],
};

const purchaseInvoices: DocType = {
  key: "purchase_invoices", slug: "purchase-invoice", label: "Faktur Pembelian", module: "Pembelian", submittable: true,
  titleField: "name", subtitleField: "supplier_id", searchFields: ["name", "bill_no", "faktur_pajak_no"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "FAKTUR PEMBELIAN",
  intro: "Catat di sini tagihan (nota/faktur) yang Anda terima dari supplier. Dokumen ini tidak dikirim ke siapa pun — isinya disalin dari nota supplier.",
  fields: [
    ...docHeader(),
    { name: "supplier_id", label: "Supplier", type: "link", link: "suppliers", required: true, inList: true },
    { name: "bill_no", label: "No. Nota/Faktur Supplier", type: "data" },
    { name: "posting_date", label: "Tanggal Nota", type: "date", required: true, inList: true, default: today },
    { name: "due_date", label: "Jatuh Tempo", type: "date", inList: true },
    { name: "faktur_pajak_no", label: "No. Faktur Pajak", type: "data", dependsOn: (d) => hasPpn(d) || !!d.faktur_pajak_no },
    { name: "purchase_receipt_id", label: "Penerimaan Barang", type: "link", link: "purchase_receipts", readOnly: true },
    { name: "is_opening", label: "Invoice Saldo Awal (hutang lama)", type: "check" },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
    { name: "outstanding_amount", label: "Sisa Tagihan", type: "currency", readOnly: true, inList: true },
  ],
  child: {
    table: "purchase_invoice_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-36", fetchFrom: "standard_buying_rate" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-36" },
    ],
  },
  makes: [{ label: "Pembayaran", rpc: "make_payment_from_purchase_invoice", arg: "p_pi", target: "payment_entries",
            when: (d) => Number(d.outstanding_amount) > 0 },
          { label: "Retur Pembelian", rpc: "make_purchase_return", arg: "p_pi", target: "purchase_returns",
            when: (d) => !d.is_opening }],
};

const salesOrders: DocType = {
  key: "sales_orders", slug: "sales-order", label: "Sales Order", module: "Penjualan", submittable: true,
  titleField: "name", subtitleField: "customer_id", searchFields: ["name", "po_no", "remarks"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "SALES ORDER",
  fields: [
    ...docHeader(),
    { name: "customer_id", label: "Customer", type: "link", link: "customers", required: true, inList: true },
    { name: "sales_person_id", label: "Tenaga Penjualan", type: "link", link: "sales_persons", inList: true, linkFilters: { disabled: false } },
    { name: "transaction_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "delivery_date", label: "Tgl. Kirim", type: "date" },
    { name: "po_no", label: "No. PO Customer", type: "data" },
    { name: "set_warehouse_id", label: "Gudang Asal", type: "link", link: "warehouses" },
    { name: "per_delivered", dependsOn: (d) => !!d.id, label: "% Terkirim", type: "percent", readOnly: true, inList: true },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
  ],
  child: {
    table: "sales_order_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-36", fetchFrom: "standard_selling_rate" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-36" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "delivered_qty", label: "Terkirim", type: "float", readOnly: true, width: "w-24" },
    ],
  },
  makes: [{ label: "Surat Jalan", rpc: "make_delivery_note", arg: "p_so", target: "delivery_notes",
            when: (d) => Number(d.per_delivered) < 100 }],
};

const deliveryNotes: DocType = {
  key: "delivery_notes", slug: "delivery-note", label: "Surat Jalan", module: "Penjualan", submittable: true,
  titleField: "name", subtitleField: "customer_id", searchFields: ["name", "vehicle_no"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "SURAT JALAN",
  fields: [
    ...docHeader(),
    { name: "customer_id", label: "Customer", type: "link", link: "customers", required: true, inList: true },
    { name: "sales_person_id", label: "Tenaga Penjualan", type: "link", link: "sales_persons", inList: true, linkFilters: { disabled: false } },
    { name: "posting_date", label: "Tanggal Kirim", type: "date", required: true, inList: true, default: today },
    { name: "sales_order_id", label: "Sales Order", type: "link", link: "sales_orders", readOnly: true, inList: true },
    { name: "set_warehouse_id", label: "Gudang Asal", type: "link", link: "warehouses" },
    { name: "vehicle_no", label: "No. Kendaraan", type: "data" },
    { name: "driver_name", label: "Nama Sopir", type: "data" },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
  ],
  child: {
    table: "delivery_note_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-56" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-32", fetchFrom: "standard_selling_rate" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-32" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "batch_no", label: "Batch (kosong=FEFO)", type: "data", width: "w-36" },
      { name: "batch_allocation", label: "Alokasi Batch", type: "data", readOnly: true },
      { name: "so_item_id", label: "", type: "data", readOnly: true, width: "hidden" },
    ],
  },
  makes: [{ label: "Invoice", rpc: "make_sales_invoice", arg: "p_dn", target: "sales_invoices" }],
};

const salesInvoices: DocType = {
  key: "sales_invoices", slug: "sales-invoice", label: "Invoice", module: "Penjualan", submittable: true,
  titleField: "name", subtitleField: "customer_id", searchFields: ["name", "faktur_pajak_no"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "INVOICE",
  fields: [
    ...docHeader(),
    { name: "customer_id", label: "Customer", type: "link", link: "customers", required: true, inList: true },
    { name: "sales_person_id", label: "Tenaga Penjualan", type: "link", link: "sales_persons", inList: true, linkFilters: { disabled: false } },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "due_date", label: "Jatuh Tempo", type: "date", inList: true },
    { name: "faktur_pajak_no", label: "No. Faktur Pajak", type: "data", dependsOn: (d) => hasPpn(d) || !!d.faktur_pajak_no },
    { name: "delivery_note_id", label: "Surat Jalan", type: "link", link: "delivery_notes", readOnly: true },
    { name: "is_opening", label: "Invoice Saldo Awal (piutang lama)", type: "check" },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
    { name: "outstanding_amount", label: "Sisa Tagihan", type: "currency", readOnly: true, inList: true },
  ],
  child: {
    table: "sales_invoice_items", label: "Item",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-36", fetchFrom: "standard_selling_rate" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-36" },
    ],
  },
  makes: [{ label: "Pembayaran", rpc: "make_payment_from_sales_invoice", arg: "p_si", target: "payment_entries",
            when: (d) => Number(d.outstanding_amount) > 0 },
          { label: "Retur Penjualan", rpc: "make_sales_return", arg: "p_si", target: "sales_returns",
            when: (d) => !d.is_opening }],
};

// ------------------------- STOK OPNAME & RETUR ------------------------
const stockReconciliations: DocType = {
  key: "stock_reconciliations", slug: "stock-opname", label: "Stok Opname", module: "Stok", submittable: true,
  titleField: "name", subtitleField: "warehouse_id", searchFields: ["name", "remarks"],
  orderBy: { column: "created_at", ascending: false },
  fields: [
    ...docHeader(),
    { name: "posting_date", label: "Tanggal Opname", type: "date", required: true, inList: true, default: today },
    { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", required: true, inList: true },
    { name: "difference_amount", label: "Nilai Selisih", type: "currency", readOnly: true, inList: true },
    { name: "difference_account_id", label: "Akun Selisih (kosong = Penyesuaian Persediaan)", type: "link", link: "accounts" },
    { name: "remarks", label: "Keterangan", type: "text" },
  ],
  child: {
    table: "stock_reconciliation_items", label: "Hasil Hitung Fisik",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-56" },
      { name: "batch_no", label: "No. Batch", type: "data", width: "w-32" },
      { name: "expiry_date", label: "Exp. (batch baru)", type: "date", width: "w-36" },
      { name: "counted_qty", label: "Qty Fisik", type: "float", required: true, width: "w-28" },
      { name: "rate", label: "Harga (selisih lebih)", type: "currency", width: "w-36" },
      { name: "system_qty", label: "Qty Sistem", type: "float", readOnly: true, width: "w-28" },
      { name: "difference_qty", label: "Selisih", type: "float", readOnly: true, width: "w-24" },
      { name: "difference_amount", label: "Nilai Selisih", type: "currency", readOnly: true, width: "w-32" },
    ],
  },
  actions: [{ label: "Ambil Stok Sistem", rpc: "load_stock_reconciliation", arg: "p_sr" }],
};

const salesReturns: DocType = {
  key: "sales_returns", slug: "sales-return", label: "Retur Penjualan", module: "Penjualan", submittable: true,
  titleField: "name", subtitleField: "customer_id", searchFields: ["name", "remarks"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "NOTA RETUR PENJUALAN",
  fields: [
    ...docHeader(),
    { name: "customer_id", label: "Customer", type: "link", link: "customers", required: true, inList: true },
    { name: "sales_person_id", label: "Tenaga Penjualan", type: "link", link: "sales_persons", inList: true, linkFilters: { disabled: false } },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "sales_invoice_id", label: "Sales Invoice Asal", type: "link", link: "sales_invoices", required: true,
      linkFilters: { docstatus: 1 } },
    { name: "update_stock", label: "Barang kembali ke gudang", type: "check", default: true },
    { name: "set_warehouse_id", label: "Gudang Penerima", type: "link", link: "warehouses", dependsOn: (d) => !!d.update_stock },
    { name: "reason", label: "Alasan Retur", type: "data" },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
    { name: "applied_amount", label: "Mengurangi Piutang", type: "currency", readOnly: true },
  ],
  child: {
    table: "sales_return_items", label: "Item Diretur",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-36" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-36" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "batch_no", label: "No. Batch", type: "data", width: "w-32" },
    ],
  },
};

const purchaseReturns: DocType = {
  key: "purchase_returns", slug: "purchase-return", label: "Retur Pembelian", module: "Pembelian", submittable: true,
  titleField: "name", subtitleField: "supplier_id", searchFields: ["name", "remarks"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "NOTA RETUR PEMBELIAN",
  fields: [
    ...docHeader(),
    { name: "supplier_id", label: "Supplier", type: "link", link: "suppliers", required: true, inList: true },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "purchase_invoice_id", label: "Purchase Invoice Asal", type: "link", link: "purchase_invoices", required: true,
      linkFilters: { docstatus: 1 } },
    { name: "update_stock", label: "Barang dikeluarkan dari gudang", type: "check", default: true },
    { name: "set_warehouse_id", label: "Gudang Asal Barang", type: "link", link: "warehouses", dependsOn: (d) => !!d.update_stock },
    { name: "reason", label: "Alasan Retur", type: "data" },
    { name: "remarks", label: "Keterangan", type: "text" },
    ...tradeTotals(),
    { name: "applied_amount", label: "Mengurangi Hutang", type: "currency", readOnly: true },
  ],
  child: {
    table: "purchase_return_items", label: "Item Diretur",
    fields: [
      { name: "item_id", label: "Item", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-24" },
      { name: "rate", label: "Harga", type: "currency", width: "w-36" },
      { name: "discount_percent", label: "Disk %", type: "percent", width: "w-20" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-36" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "batch_no", label: "No. Batch (kosong = FEFO)", type: "data", width: "w-36" },
      { name: "batch_allocation", label: "Alokasi Batch", type: "data", readOnly: true },
    ],
  },
};

// ----------------------------- PRODUKSI -------------------------------
const boms: DocType = {
  key: "boms", slug: "bom", label: "Formula (BOM)", module: "Produksi", submittable: true,
  titleField: "name", subtitleField: "item_id", searchFields: ["name", "remarks"],
  orderBy: { column: "created_at", ascending: false },
  fields: [
    ...docHeader(),
    { name: "item_id", label: "Produk Jadi", type: "link", link: "items", required: true, inList: true },
    { name: "qty", label: "Ukuran Batch Formula (qty hasil)", type: "float", required: true, default: 1, inList: true },
    { name: "remarks", label: "Keterangan", type: "text" },
  ],
  child: {
    table: "bom_items", label: "Bahan (untuk ukuran batch di atas)",
    fields: [
      { name: "item_id", label: "Bahan", type: "link", link: "items", required: true, width: "min-w-64" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-28" },
    ],
  },
  makes: [{ label: "Perintah Produksi", rpc: "make_work_order", arg: "p_bom", target: "work_orders" }],
};

const workOrders: DocType = {
  key: "work_orders", slug: "work-order", label: "Perintah Produksi", module: "Produksi", submittable: true,
  titleField: "name", subtitleField: "item_id", searchFields: ["name", "batch_no", "remarks"],
  orderBy: { column: "created_at", ascending: false },
  fields: [
    ...docHeader(),
    { name: "bom_id", label: "Formula (BOM)", type: "link", link: "boms", required: true, inList: true, linkFilters: { docstatus: 1 } },
    { name: "item_id", label: "Produk Jadi", type: "link", link: "items", readOnly: true, inList: true },
    { name: "qty", label: "Qty Diproduksi", type: "float", required: true, inList: true },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "source_warehouse_id", label: "Gudang Bahan", type: "link", link: "warehouses" },
    { name: "target_warehouse_id", label: "Gudang Hasil Produksi", type: "link", link: "warehouses", required: true },
    { name: "batch_no", label: "No. Batch Hasil", type: "data" },
    { name: "mfg_date", label: "Tgl. Produksi", type: "date" },
    { name: "expiry_date", label: "Tgl. Kedaluwarsa", type: "date" },
    { name: "total_cost", label: "Total Biaya Bahan", type: "currency", readOnly: true },
    { name: "unit_cost", label: "Biaya per Unit", type: "currency", readOnly: true },
    { name: "remarks", label: "Keterangan", type: "text" },
  ],
  child: {
    table: "work_order_items", label: "Bahan yang Dipakai",
    fields: [
      { name: "item_id", label: "Bahan", type: "link", link: "items", required: true, width: "min-w-56" },
      { name: "qty", label: "Qty", type: "float", required: true, width: "w-28" },
      { name: "warehouse_id", label: "Gudang", type: "link", link: "warehouses", width: "min-w-36" },
      { name: "batch_no", label: "No. Batch (kosong = FEFO)", type: "data", width: "w-36" },
      { name: "rate", label: "Harga Pokok", type: "currency", readOnly: true, width: "w-32" },
      { name: "amount", label: "Jumlah", type: "currency", readOnly: true, width: "w-32" },
      { name: "batch_allocation", label: "Alokasi Batch", type: "data", readOnly: true },
    ],
  },
  actions: [{ label: "Hitung Bahan dari BOM", rpc: "load_work_order_items", arg: "p_wo" }],
};

// --------------------------- AKUNTANSI --------------------------------
const ACCOUNT_TYPES = ["Kas", "Bank", "Piutang", "Persediaan", "PPN Masukan", "Aset Tetap", "Akumulasi Penyusutan",
  "Hutang", "Barang Diterima Belum Ditagih", "PPN Keluaran", "Pajak", "Ekuitas", "Ekuitas Saldo Awal",
  "Pendapatan", "HPP", "Penyesuaian Persediaan", "Beban"];

const accounts: DocType = {
  key: "accounts", slug: "account", label: "Bagan Akun", module: "Akuntansi", isMaster: true,
  titleField: "code", subtitleField: "name", linkLabel: ["code", "name"],
  searchFields: ["code", "name"], orderBy: { column: "code", ascending: true },
  fields: [
    { name: "code", label: "Kode Akun", type: "data", required: true, inList: true },
    { name: "name", label: "Nama Akun", type: "data", required: true, inList: true },
    { name: "parent_id", label: "Induk (akun grup)", type: "link", link: "accounts", inList: true, linkFilters: { is_group: true } },
    { name: "root_type", label: "Kelompok", type: "select", required: true, inList: true, default: "Beban",
      options: ["Aset", "Kewajiban", "Ekuitas", "Pendapatan", "Beban"] },
    { name: "account_type", label: "Tipe Akun", type: "select", inList: true, options: ACCOUNT_TYPES },
    { name: "is_group", label: "Akun Grup (tidak bisa diposting)", type: "check", inList: true },
    { name: "is_default", label: "Akun default untuk tipe ini", type: "check" },
    { name: "disabled", label: "Nonaktif", type: "check" },
  ],
};

const paymentEntries: DocType = {
  key: "payment_entries", slug: "payment-entry", label: "Pembayaran", module: "Akuntansi", submittable: true,
  titleField: "name", subtitleField: "payment_type", searchFields: ["name", "reference_no", "remarks"],
  orderBy: { column: "created_at", ascending: false },
  printTitle: (d) => (d.payment_type === "Terima" ? "BUKTI PENERIMAAN KAS/BANK" : d.payment_type === "Bayar" ? "BUKTI PENGELUARAN KAS/BANK" : "BUKTI TRANSFER KAS/BANK"),
  fields: [
    ...docHeader(),
    { name: "payment_type", label: "Jenis", type: "select", required: true, inList: true, default: "Terima",
      options: ["Terima", "Bayar", "Transfer Internal"] },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "customer_id", label: "Customer", type: "link", link: "customers", inList: true, dependsOn: (d) => d.payment_type === "Terima" },
    { name: "supplier_id", label: "Supplier", type: "link", link: "suppliers", inList: true, dependsOn: (d) => d.payment_type === "Bayar" },
    { name: "paid_amount", label: "Jumlah", type: "currency", required: true, inList: true },
    { name: "paid_from_account_id", label: "Dari Akun (kosong = default)", type: "link", link: "accounts" },
    { name: "paid_to_account_id", label: "Ke Akun (kosong = default)", type: "link", link: "accounts" },
    { name: "reference_no", label: "No. Referensi / Bukti Transfer / Giro", type: "data" },
    { name: "reference_date", label: "Tgl. Referensi", type: "date" },
    { name: "remarks", label: "Keterangan", type: "text" },
    { name: "total_allocated", label: "Total Dialokasikan ke Invoice", type: "currency", readOnly: true, section: "Total" },
    { name: "unallocated_amount", label: "Belum Dialokasikan (uang muka)", type: "currency", readOnly: true },
  ],
  child: {
    table: "payment_entry_references", label: "Alokasi ke Invoice",
    fields: [
      { name: "sales_invoice_id", label: "Invoice", type: "link", link: "sales_invoices", width: "min-w-48",
        dependsOn: (d) => d.payment_type !== "Bayar",
        linkFilters: (d) => ({ customer_id: d.customer_id, "outstanding_amount.gt": 0 }) },
      { name: "purchase_invoice_id", label: "Faktur Pembelian", type: "link", link: "purchase_invoices", width: "min-w-48",
        dependsOn: (d) => d.payment_type !== "Terima",
        linkFilters: (d) => ({ supplier_id: d.supplier_id, "outstanding_amount.gt": 0 }) },
      { name: "outstanding_amount", label: "Sisa Tagihan", type: "currency", readOnly: true, width: "w-36",
        fetchFrom: "outstanding_amount", fetchOn: ["sales_invoice_id", "purchase_invoice_id"] },
      { name: "allocated_amount", label: "Dialokasikan", type: "currency", required: true, width: "w-40",
        fetchFrom: "outstanding_amount", fetchOn: ["sales_invoice_id", "purchase_invoice_id"] },
    ],
  },
  actions: [{ label: "Ambil Invoice Belum Lunas", rpc: "get_outstanding_invoices", arg: "p_pe",
              when: (d) => d.payment_type !== "Transfer Internal" }],
  liveTotals: (d, rows) => {
    const alloc = rows.reduce((s, r) => s + Number(r.allocated_amount ?? 0), 0);
    return { total_allocated: alloc, unallocated_amount: Number(d.paid_amount ?? 0) - alloc };
  },
};

const journalEntries: DocType = {
  key: "journal_entries", slug: "journal-entry", label: "Jurnal Umum", module: "Akuntansi", submittable: true,
  titleField: "name", subtitleField: "voucher_type", searchFields: ["name", "cheque_no", "remarks"],
  orderBy: { column: "created_at", ascending: false }, printTitle: "BUKTI JURNAL",
  fields: [
    ...docHeader(),
    { name: "voucher_type", label: "Jenis Jurnal", type: "select", required: true, inList: true, default: "Jurnal Umum",
      options: ["Jurnal Umum", "Kas Masuk", "Kas Keluar", "Bank Masuk", "Bank Keluar", "Penyesuaian", "Saldo Awal"] },
    { name: "posting_date", label: "Tanggal", type: "date", required: true, inList: true, default: today },
    { name: "cheque_no", label: "No. Bukti / Cek", type: "data" },
    { name: "remarks", label: "Keterangan", type: "text", inList: true },
    { name: "total_debit", label: "Total Debit", type: "currency", readOnly: true, section: "Total", inList: true },
    { name: "total_credit", label: "Total Kredit", type: "currency", readOnly: true },
  ],
  child: {
    table: "journal_entry_accounts", label: "Akun",
    fields: [
      { name: "account_id", label: "Akun", type: "link", link: "accounts", required: true, width: "min-w-60" },
      { name: "customer_id", label: "Customer", type: "link", link: "customers", width: "min-w-40" },
      { name: "supplier_id", label: "Supplier", type: "link", link: "suppliers", width: "min-w-40" },
      { name: "debit", label: "Debit", type: "currency", width: "w-36" },
      { name: "credit", label: "Kredit", type: "currency", width: "w-36" },
      { name: "user_remark", label: "Keterangan", type: "data", width: "min-w-40" },
    ],
  },
  liveTotals: (_d, rows) => ({
    total_debit: rows.reduce((s, r) => s + Number(r.debit ?? 0), 0),
    total_credit: rows.reduce((s, r) => s + Number(r.credit ?? 0), 0),
  }),
};

export const DOCTYPES: DocType[] = [
  items, warehouses, stockEntries, stockReconciliations,
  boms, workOrders,
  suppliers, purchaseOrders, purchaseReceipts, purchaseInvoices, purchaseReturns,
  customers, salesPersons, salesOrders, deliveryNotes, salesInvoices, salesReturns,
  paymentEntries, journalEntries, accounts,
  uoms, itemGroups, companies,
];

export const byKey = Object.fromEntries(DOCTYPES.map((d) => [d.key, d])) as Record<string, DocType>;
export const bySlug = Object.fromEntries(DOCTYPES.map((d) => [d.slug, d])) as Record<string, DocType>;

export const docUrl = (key: string, id?: string) => `/app/${byKey[key].slug}${id ? `/${id}` : ""}`;

export function defaultsFor(fields: Field[]) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.default !== undefined) out[f.name] = typeof f.default === "function" ? (f.default as () => unknown)() : f.default;
    else if (f.type === "check") out[f.name] = false;
  }
  return out;
}

// PostgREST select dengan embed label untuk field link
export function selectWithLinks(dt: DocType, onlyList = false) {
  const parts = ["*"];
  for (const f of dt.fields) {
    if (f.type !== "link" || (onlyList && !f.inList)) continue;
    const target = byKey[f.link!];
    const cols = Array.from(new Set([target.valueField ?? "id", ...(target.linkLabel ?? [target.titleField])])).join(",");
    parts.push(`${f.name}__l:${target.key}!${f.name}(${cols})`);
  }
  return parts.join(",");
}

export function linkText(dt: DocType | undefined, row: Record<string, unknown> | null | undefined) {
  if (!dt || !row) return "";
  const cols = dt.linkLabel ?? [dt.titleField];
  return cols.map((c) => row[c]).filter(Boolean).join(" · ");
}

export const MODULES: { name: DocType["module"]; reports?: { label: string; href: string; perm: string }[] }[] = [
  { name: "Stok", reports: [
    { label: "Saldo Stok", href: "/reports/stock-balance", perm: "stock_ledger" },
    { label: "Stok per Batch & Kedaluwarsa", href: "/reports/batch-stock", perm: "stock_ledger" },
    { label: "Buku Besar Stok", href: "/reports/stock-ledger", perm: "stock_ledger" },
    { label: "Mutasi Stok", href: "/reports/stock-movement", perm: "stock_ledger" },
    { label: "Barang di Bawah Minimum", href: "/reports/reorder", perm: "stock_ledger" },
  ] },
  { name: "Produksi", reports: [
    { label: "Laporan Produksi", href: "/reports/production", perm: "work_orders" },
    { label: "Pemakaian Bahan", href: "/reports/production-materials", perm: "work_orders" },
  ] },
  { name: "Pembelian", reports: [
    { label: "Pembelian per Faktur", href: "/reports/purchase-invoices", perm: "purchase_invoices" },
    { label: "Pembelian per Barang & Supplier", href: "/reports/purchase-items", perm: "purchase_invoices" },
    { label: "Pesanan Pembelian Belum Diterima", href: "/reports/purchase-orders-pending", perm: "purchase_orders" },
    { label: "Penerimaan Barang", href: "/reports/receipts", perm: "purchase_receipts" },
    { label: "Umur Hutang", href: "/reports/payable", perm: "purchase_invoices" },
  ] },
  { name: "Penjualan", reports: [
    { label: "Penjualan per Faktur", href: "/reports/sales-invoices", perm: "sales_invoices" },
    { label: "Penjualan per Barang, Pelanggan & Sales", href: "/reports/sales-items", perm: "sales_invoices" },
    { label: "Pencapaian Target Sales", href: "/reports/sales-target", perm: "sales_invoices" },
    { label: "Pesanan Penjualan Belum Terkirim", href: "/reports/sales-orders-pending", perm: "sales_orders" },
    { label: "Pengiriman Barang", href: "/reports/deliveries", perm: "delivery_notes" },
    { label: "Umur Piutang", href: "/reports/receivable", perm: "sales_invoices" },
  ] },
  { name: "Akuntansi", reports: [
    { label: "Jurnal Umum", href: "/reports/journal", perm: "gl_entries" },
    { label: "Buku Besar", href: "/reports/general-ledger", perm: "gl_entries" },
    { label: "Neraca Saldo", href: "/reports/trial-balance", perm: "gl_entries" },
    { label: "Laba Rugi", href: "/reports/profit-loss", perm: "gl_entries" },
    { label: "Neraca", href: "/reports/balance-sheet", perm: "gl_entries" },
  ] },
  { name: "Pengaturan", reports: [
    { label: "Pengguna & Role", href: "/users", perm: "users" },
    { label: "Desain Cetakan", href: "/print-designs", perm: "print_designs" },
    { label: "Cetak LX-310 Surat Jalan", href: "/dm-layouts", perm: "print_designs" },
    { label: "Penomoran Dokumen", href: "/numbering", perm: "numbering" },
    { label: "Audit Trail", href: "/audit-log", perm: "audit_log" },
  ] },
];
