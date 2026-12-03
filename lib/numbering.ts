// Penomoran dokumen: aturan susunan nomor yang sama dengan fungsi database
// format_doc_name / numbering_period_key (migrasi 0021). Dipakai untuk pratinjau
// "Nomor berikutnya" di menu Pengaturan -> Penomoran Dokumen.

export type NumberingCfg = {
  doctype: string;
  prefix: string;
  separator: string;
  year_format: "none" | "YY" | "YYYY";
  month_format: "none" | "MM";
  digits: number;
  reset: "never" | "yearly" | "monthly";
};

/** 14 jenis dokumen bernomor otomatis, urut seperti di rancangan. */
export const NUMBERING_DOCS: { doctype: string; label: string }[] = [
  { doctype: "sales_orders", label: "Sales Order" },
  { doctype: "delivery_notes", label: "Surat Jalan" },
  { doctype: "sales_invoices", label: "Invoice" },
  { doctype: "sales_returns", label: "Retur Penjualan" },
  { doctype: "purchase_orders", label: "Purchase Order" },
  { doctype: "purchase_receipts", label: "Penerimaan Barang" },
  { doctype: "purchase_invoices", label: "Faktur Pembelian" },
  { doctype: "purchase_returns", label: "Retur Pembelian" },
  { doctype: "payment_entries", label: "Pembayaran" },
  { doctype: "journal_entries", label: "Jurnal Umum" },
  { doctype: "stock_entries", label: "Mutasi Stok" },
  { doctype: "stock_reconciliations", label: "Stok Opname" },
  { doctype: "boms", label: "Formula (BOM)" },
  { doctype: "work_orders", label: "Perintah Produksi" },
];

const pad = (n: number, w: number) => String(n).padStart(w, "0");
const yy = (d: Date) => pad(d.getFullYear() % 100, 2);
const mm = (d: Date) => pad(d.getMonth() + 1, 2);

/** Kunci periode penghitung: '2612' (bulanan), '26' (tahunan), 'all' (tidak pernah). */
export function periodKey(cfg: NumberingCfg, d: Date): string {
  return cfg.reset === "monthly" ? yy(d) + mm(d) : cfg.reset === "yearly" ? yy(d) : "all";
}

/** Susun nomor, mis. formatDocName(INV, 3 Des 2026, 1) -> 'INV. 26120001'. */
export function formatDocName(cfg: NumberingCfg, d: Date, n: number): string {
  const year = cfg.year_format === "YY" ? yy(d) : cfg.year_format === "YYYY" ? String(d.getFullYear()) : "";
  const month = cfg.month_format === "MM" ? mm(d) : "";
  return cfg.prefix + cfg.separator + year + month + pad(n, cfg.digits);
}
