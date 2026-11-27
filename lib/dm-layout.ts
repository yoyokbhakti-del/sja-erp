// =====================================================================
// Pengaturan cetak dot-matrix (Epson LX-310) – Surat Jalan.
// Disimpan di tabel dm_layouts (satu baris per doctype). Semua ukuran
// dalam KARAKTER dan BARIS, karena printer dot-matrix mencetak per huruf.
// =====================================================================

export type DnColKey = "no" | "item_name" | "item_code" | "batch" | "exp" | "mfg" | "qty" | "uom" | "reg_no" | "blank";
export type DnRightKey = "date" | "no" | "so" | "po" | "vehicle" | "driver" | "wh" | "cust_code";

export type DnCol = { key: DnColKey; h: string; w: number; a?: "l" | "r" | "c" };
export type DnCfg = {
  cpi: 10 | 12;                 // 10 cpi = 80 kolom (huruf besar), 12 cpi = 96 kolom
  title: string;
  showCoAddress: boolean; showCoPhone: boolean;
  partyLabel: string; showPartyAddr: boolean; showPartyPhone: boolean; showPartyNpwp: boolean;
  right: { key: DnRightKey; label: string }[];
  cols: DnCol[];                // kolom Nama Barang lebarnya otomatis (sisa lebar)
  rowsPerPage: number;
  totalQty: boolean; totalQtyLabel: string;
  note: string; showRemarks: boolean;
  signs: string[];              // {perusahaan} = nama perusahaan
};

export const DN_COLS: { key: DnColKey; label: string; h: string; w: number; a?: "l" | "r" | "c" }[] = [
  { key: "no", label: "No. urut", h: "No", w: 3, a: "r" },
  { key: "item_name", label: "Nama Barang (lebar otomatis)", h: "Nama Barang", w: 0 },
  { key: "item_code", label: "Kode Barang", h: "Kode", w: 10 },
  { key: "batch", label: "No. Batch", h: "No. Batch", w: 23 },
  { key: "exp", label: "Tgl. Kedaluwarsa", h: "Exp.", w: 11 },
  { key: "mfg", label: "Tgl. Produksi", h: "Tgl. Prod.", w: 11 },
  { key: "reg_no", label: "No. Registrasi", h: "No. Reg.", w: 14 },
  { key: "qty", label: "Kuantitas", h: "Kuant.", w: 8, a: "r" },
  { key: "uom", label: "Satuan", h: "Sat.", w: 6 },
  { key: "blank", label: "Kolom kosong (tulis tangan)", h: "Ket.", w: 10 },
];

export const DN_RIGHT: { key: DnRightKey; label: string }[] = [
  { key: "date", label: "Tanggal" },
  { key: "no", label: "No." },
  { key: "so", label: "No. SO" },
  { key: "po", label: "No. PO" },
  { key: "vehicle", label: "Kendaraan" },
  { key: "driver", label: "Sopir" },
  { key: "wh", label: "Gudang" },
  { key: "cust_code", label: "Kode Pelanggan" },
];

export const DN_MAX_RIGHT = 7;      // + baris "Lembar" = 8 baris di atas tabel
export const DN_MIN_ROWS = 3, DN_MAX_ROWS = 16;

export function defaultDn(): DnCfg {
  return {
    cpi: 10,
    title: "SURAT JALAN",
    showCoAddress: true, showCoPhone: true,
    partyLabel: "Pelanggan", showPartyAddr: true, showPartyPhone: true, showPartyNpwp: true,
    right: [
      { key: "date", label: "Tanggal" }, { key: "no", label: "No." }, { key: "so", label: "No. SO" },
      { key: "po", label: "No. PO" }, { key: "vehicle", label: "Kendaraan" }, { key: "driver", label: "Sopir" },
    ],
    cols: [
      { key: "no", h: "No", w: 3, a: "r" },
      { key: "item_name", h: "Nama Barang", w: 0 },
      { key: "batch", h: "No. Batch", w: 23 },
      { key: "qty", h: "Kuant.", w: 8, a: "r" },
      { key: "uom", h: "Sat.", w: 6 },
    ],
    rowsPerPage: 8,
    totalQty: true, totalQtyLabel: "Total Kuantitas",
    note: "Barang telah diterima dalam keadaan baik dan jumlah yang benar.",
    showRemarks: true,
    signs: ["Penerima", "Sopir", "{perusahaan}"],
  };
}

export const dnWidth = (c: Pick<DnCfg, "cpi">) => (c.cpi === 12 ? 96 : 80);

/** Lebar akhir tiap kolom: Nama Barang (atau kolom terakhir) mengisi sisa lebar. */
export function dnColWidths(c: DnCfg): { ws: number[]; flex: number; ok: boolean } {
  const W = dnWidth(c);
  const ws = c.cols.map((x) => (x.key === "item_name" ? 0 : Math.max(1, x.w)));
  let flex = c.cols.findIndex((x) => x.key === "item_name");
  if (flex < 0) flex = ws.length - 1;
  const used = 1 + ws.reduce((s, w, i) => s + (i === flex ? 0 : w) + 1, 0);
  ws[flex] = W - used;
  return { ws, flex, ok: ws[flex] >= 3 };
}

const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const int = (v: unknown, d: number, lo: number, hi: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** Gabungkan konfigurasi tersimpan dengan bawaan (tolak nilai di luar pilihan). */
export function mergeDn(raw: unknown): DnCfg {
  const d = defaultDn();
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const colKeys = DN_COLS.map((x) => x.key);
  const rightKeys = DN_RIGHT.map((x) => x.key);
  const cols = Array.isArray(c.cols)
    ? (c.cols as DnCol[]).filter((x) => x && colKeys.includes(x.key)).map((x) => ({
        key: x.key, h: str(x.h).slice(0, 40), w: int(x.w, 8, 1, 90),
        ...(x.a === "l" || x.a === "r" || x.a === "c" ? { a: x.a } : {}),
      }))
    : d.cols;
  const right = Array.isArray(c.right)
    ? (c.right as DnCfg["right"]).filter((x) => x && rightKeys.includes(x.key)).slice(0, DN_MAX_RIGHT)
        .map((x) => ({ key: x.key, label: str(x.label).slice(0, 20) }))
    : d.right;
  const out: DnCfg = {
    cpi: c.cpi === 12 ? 12 : 10,
    title: str(c.title, d.title).slice(0, 40),
    showCoAddress: bool(c.showCoAddress, d.showCoAddress), showCoPhone: bool(c.showCoPhone, d.showCoPhone),
    partyLabel: str(c.partyLabel, d.partyLabel).slice(0, 11),
    showPartyAddr: bool(c.showPartyAddr, d.showPartyAddr), showPartyPhone: bool(c.showPartyPhone, d.showPartyPhone),
    showPartyNpwp: bool(c.showPartyNpwp, d.showPartyNpwp),
    right,
    cols: cols.length ? cols : d.cols,
    rowsPerPage: int(c.rowsPerPage, d.rowsPerPage, DN_MIN_ROWS, DN_MAX_ROWS),
    totalQty: bool(c.totalQty, d.totalQty), totalQtyLabel: str(c.totalQtyLabel, d.totalQtyLabel).slice(0, 30),
    note: str(c.note, d.note).slice(0, 300), showRemarks: bool(c.showRemarks, d.showRemarks),
    signs: Array.isArray(c.signs) ? (c.signs as unknown[]).map((x) => str(x).slice(0, 24)).slice(0, 4) : d.signs,
  };
  // tabel terlalu lebar -> kembali ke kolom bawaan
  if (!dnColWidths(out).ok) out.cols = d.cols.map((x) => ({ ...x }));
  return out;
}
