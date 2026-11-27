import { localISO } from "@/lib/format";
/** Tanggal 1 bulan berjalan (awal periode bawaan laporan transaksi). */
export const monthStart = () => { const d = new Date(); d.setDate(1); return localISO(d); };
/** Filter periode standar: posting_date dari / sampai. */
export const periodFilters = (col = "posting_date") => [
  { key: `${col}_from`, label: "Dari Tanggal", type: "date" as const, op: "gte" as const },
  { key: `${col}_to`, label: "Sampai Tanggal", type: "date" as const, op: "lte" as const },
];
