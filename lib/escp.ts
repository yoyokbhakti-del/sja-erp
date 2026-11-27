// =====================================================================
// Cetak mode teks untuk printer dot-matrix (Epson LX-310, ESC/P).
// Kertas ½ continuous form 9,5 x 5,5 inci.
//   - 12 cpi (Elite)  -> 96 kolom pada lebar cetak 8 inci
//   - 1/8 inci/baris  -> 44 baris per lembar 5,5 inci (garis kotak menyambung)
//   - tabel karakter PC437 untuk garis kotak
// Satu "lembar" = kanvas 96 x 44 karakter. Huruf tebal disimpan per sel.
// =====================================================================

import { dnColWidths, mergeDn, type DnCfg } from "./dm-layout";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const COLS = 96;
export const LINES = 44;
const ROWS_PER_PAGE = 8;

// ------------------------------- kanvas -------------------------------
/** big = lebar ganda + tinggi ganda + tebal (2 baris); wide = lebar ganda 12 cpi + tebal (1 baris); small = condensed. */
export type SpanStyle = "big" | "wide" | "small";
export type Span = { col: number; text: string; style: SpanStyle };
/** lebar satu huruf (mm) untuk gaya span pada cpi kanvas */
export const spanCharMm = (cpi: number, st: SpanStyle) =>
  st === "big" ? (2 * 25.4) / cpi : st === "wide" ? (2 * 25.4) / 12 : 25.4 / (cpi === 10 ? 17.14 : 20);
class Canvas {
  /** w = jumlah kolom: 96 pada 12 cpi, 80 pada 10 cpi (huruf lebih besar). Lebar cetak sama 8 inci. */
  constructor(public w = COLS, public cpi: 10 | 12 = 12) {
    this.ch = Array.from({ length: LINES }, () => Array(w).fill(" "));
    this.bold = Array.from({ length: LINES }, () => Array(w).fill(false));
  }
  ch: string[][];
  bold: boolean[][];
  /** Tulisan khusus per baris (huruf besar / kecil) yang dicetak di atas grid dengan posisi absolut. */
  spans: Record<number, Span[]> = {};
  span(r: number, col: number, text: string, style: SpanStyle) {
    (this.spans[r] ??= []).push({ col, text: ascii(text), style });
  }
  put(r: number, c: number, text: string, b = false) {
    if (r < 0 || r >= LINES) return;
    for (let i = 0; i < text.length; i++) {
      const x = c + i;
      if (x < 0 || x >= this.w) continue;
      this.ch[r][x] = text[i];
      this.bold[r][x] = b;
    }
  }
  right(r: number, endCol: number, text: string, b = false) { this.put(r, endCol - text.length, text, b); }
  center(r: number, c: number, w: number, text: string, b = false) {
    const t = text.slice(0, w);
    this.put(r, c + Math.floor((w - t.length) / 2), t, b);
  }
}

// ----------------------------- format ---------------------------------
const idn = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const idn2 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n0 = (v: unknown) => (v === null || v === undefined || v === "" ? "" : idn.format(Number(v)));
const n2 = (v: unknown) => idn2.format(Number(v || 0));
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const tgl = (v: unknown) => {
  if (!v) return "";
  const d = new Date(String(v).length === 10 ? `${v}T00:00:00` : String(v));
  return `${String(d.getDate()).padStart(2, "0")} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
};
const ascii = (s: unknown) =>
  String(s ?? "").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/×/g, "x")
    .normalize("NFKD").replace(/[^\x20-\x7e]/g, "");
const fit = (s: unknown, w: number, align: "l" | "r" | "c" = "l") => {
  const t = ascii(s).slice(0, w);
  if (align === "r") return t.padStart(w);
  if (align === "c") return t.padStart(Math.floor((w + t.length) / 2)).padEnd(w);
  return t.padEnd(w);
};
function wrap(s: unknown, w: number): string[] {
  const words = ascii(s).split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (const wd of words) {
    if (!cur) cur = wd;
    else if ((cur + " " + wd).length <= w) cur += " " + wd;
    else { out.push(cur); cur = wd; }
  }
  if (cur) out.push(cur);
  return out;
}

// --------------------------- garis kotak ------------------------------
type Col = { h: string; w: number; a?: "l" | "r" | "c"; v: (r: Row, i: number) => unknown };
const H = "─", V = "│";
const line = (ws: number[], l: string, m: string, r: string) => l + ws.map((w) => H.repeat(w)).join(m) + r;
const colStart = (ws: number[], i: number) => 1 + ws.slice(0, i).reduce((s, w) => s + w + 1, 0);

/** Kotak kecil menyambung di bawah satu kolom tabel (Total Kuantitas / Total Rp). */
function underBox(cv: Canvas, r: number, ws: number[], i: number, label: string, value: string) {
  const x = colStart(ws, i) - 1;           // posisi garis kiri kolom
  const w = ws[i];
  // ubah garis bawah tabel jadi sambungan ke kotak
  cv.put(r, x, "┼"); cv.put(r, x + w + 1, "┼");
  if (x === 0) cv.put(r, x, "├");
  if (x + w + 1 === cv.w - 1) cv.put(r, x + w + 1, "┤");
  cv.put(r + 1, x, V); cv.put(r + 1, x + 1, fit(value, w, "r"), true); cv.put(r + 1, x + w + 1, V);
  cv.right(r + 1, x - 1, label, true);
  cv.put(r + 2, x, "└" + H.repeat(w) + "┘");
}

/** Kotak bertingkat yang menggantung langsung di garis bawah tabel, selebar kolom i0..kolom terakhir. */
function hangBox(cv: Canvas, tb: number, ws: number[], i0: number, items: [string, string, boolean][]) {
  const x = colStart(ws, i0) - 1;          // garis kiri kotak
  const xr = cv.w - 1;                     // garis kanan = tepi kanan tabel
  const w = xr - x - 1;
  cv.put(tb, x, x === 0 ? "├" : "┼");
  cv.put(tb, xr, "┤");
  let y = tb + 1;
  items.forEach(([k, v, b], i) => {
    cv.right(y, x - 1, k, true);
    cv.put(y, x, V); cv.put(y, x + 1, fit(v, w, "r"), b); cv.put(y, xr, V);
    y++;
    cv.put(y++, x, (i === items.length - 1 ? "└" : "├") + H.repeat(w) + (i === items.length - 1 ? "┘" : "┤"));
  });
}

// ------------------------- kolom Surat Jalan ---------------------------
function dnCols(dn: DnCfg, qty: Col, sat: Col): Col[] {
  const { ws } = dnColWidths(dn);
  const get: Record<string, Col["v"]> = {
    no: (_r, i) => i + 1, item_name: (r) => r.item?.name, item_code: (r) => r.item?.code,
    batch: (r) => r.batch_allocation || r.batch_no, exp: (r) => tgl(r.expiry_date), mfg: (r) => tgl(r.mfg_date),
    reg_no: (r) => r.item?.reg_number, qty: qty.v, uom: sat.v, blank: () => "",
  };
  return dn.cols.map((c, i) => {
    const col: Col = { h: c.h, w: ws[i], a: c.a ?? (c.key === "qty" || c.key === "no" ? "r" : "l"), v: get[c.key] };
    if (c.key === "qty") Object.assign(qty, col);   // supaya kotak Total Kuantitas menemukan kolomnya
    return c.key === "qty" ? qty : col;
  });
}

// ------------------------------- dokumen -------------------------------
export function buildPages(key: string, doc: Row, rows: Row[], company: Row, dnRaw?: unknown): Canvas[] {
  const isPay = key === "payment_entries";
  // Surat Jalan: tata letak dari Pengaturan Cetak LX-310 (bawaan bila belum diatur)
  const dn: DnCfg | null = key === "delivery_notes" ? mergeDn(dnRaw) : null;
  // Surat Jalan memakai huruf lebih besar: 10 cpi -> 80 kolom (bisa diganti 12 cpi -> 96 kolom)
  const big = !!dn && dn.cpi === 10;
  const W = big ? 80 : COLS;
  const RPP = dn ? dn.rowsPerPage : ROWS_PER_PAGE;
  // Surat Jalan: kolom kanan lebih ramping supaya alamat customer dapat tempat lebih lebar
  const rkW = dn || big ? 10 : 11, rvW = big ? 18 : dn ? 22 : 21;
  const rightX = W - (rkW + 2 + rvW);           // awal kolom data kanan
  const leftW = rightX - 14;                    // lebar nilai data kiri
  const priced = key === "sales_invoices" || key === "purchase_orders";
  const head = ascii(company.print_name || company.name || "").toUpperCase();
  const signer = head.replace(/\bGROUP\b/, "").replace(/^(CV|PT)\.?\s*/, "").trim();
  const title = dn ? ascii(dn.title).toUpperCase() :
    key === "sales_invoices" ? "INVOICE" :
    key === "delivery_notes" ? "SURAT JALAN" :
    key === "purchase_orders" ? "PURCHASE ORDER" :
    key === "purchase_receipts" ? "BUKTI PENERIMAAN BARANG" :
    doc.payment_type === "Terima" ? "BUKTI PENERIMAAN KAS/BANK" :
    doc.payment_type === "Bayar" ? "BUKTI PENGELUARAN KAS/BANK" : "BUKTI TRANSFER KAS/BANK";

  const gross = (r: Row) => Number(r.qty || 0) * Number(r.rate || 0);
  const No: Col = { h: "No", w: 3, a: "r", v: (_r, i) => i + 1 };
  const qty: Col = { h: "Kuant.", w: 8, a: "r", v: (r) => n0(r.qty) };
  const sat: Col = { h: "Sat.", w: 6, v: (r) => r.item?.stock_uom };
  const cols: Col[] = isPay ? [
    No,
    { h: "Untuk Pembayaran", w: 33, v: (r) => (r.si ?? r.pi)?.name + (r.pi?.bill_no ? ` (${r.pi.bill_no})` : "") },
    { h: "Tgl. Inv.", w: 11, v: (r) => tgl((r.si ?? r.pi)?.posting_date) },
    { h: "Jatuh Tempo", w: 11, v: (r) => tgl((r.si ?? r.pi)?.due_date) },
    { h: "Nilai Invoice", w: 15, a: "r", v: (r) => n2((r.si ?? r.pi)?.grand_total) },
    { h: "Dibayar", w: 16, a: "r", v: (r) => n2(r.allocated_amount) },
  ] : priced ? [
    No,
    { h: "Nama Barang", w: 31, v: (r) => r.item?.name },
    qty, sat,
    { h: "Harga", w: 11, a: "r", v: (r) => n0(r.rate) },
    { h: "Disk%", w: 5, a: "r", v: (r) => (Number(r.discount_percent) ? n0(r.discount_percent) : "") },
    { h: "Diskon", w: 10, a: "r", v: (r) => (Number(r.discount_percent) ? n0(gross(r) - Number(r.amount)) : "") },
    { h: "Jumlah", w: 13, a: "r", v: (r) => n0(r.amount) },
  ] : dn ? dnCols(dn, qty, sat) : [
    No,
    { h: "Nama Barang", w: 33, v: (r) => r.item?.name },
    { h: "No. Batch", w: 16, v: (r) => r.batch_no },
    { h: "Tgl. Prod.", w: 11, v: (r) => tgl(r.mfg_date) },
    { h: "Exp.", w: 11, v: (r) => tgl(r.expiry_date) },
    qty, sat,
  ];
  const ws = cols.map((c) => c.w);
  const tableWidth = 1 + ws.reduce((s, w) => s + w + 1, 0);
  if (tableWidth !== W) throw new Error(`Lebar tabel ${key} = ${tableWidth}, harus ${W}`);

  const p = (doc.party ?? doc.cust ?? doc.supp) as Row | undefined;
  const termDays = doc.due_date && doc.posting_date
    ? Math.round((new Date(doc.due_date).getTime() - new Date(doc.posting_date).getTime()) / 86400000)
    : p?.payment_terms_days;
  const partyLabel = dn ? dn.partyLabel : key === "purchase_orders" || key === "purchase_receipts" ? "Supplier"
    : isPay ? (doc.payment_type === "Bayar" ? "Dibayar ke" : "Terima dari") : "Pelanggan";
  const so = doc.sales_order_id__l ?? doc.delivery_note_id__l?.sales_order_id__l;
  const wh = (k: string) => doc[`${k}__l`]?.name;

  const leftKV: [string, string, boolean?][] = isPay ? [
    [partyLabel, p?.name ?? "-", true],
    ["Akun", doc.payment_type === "Bayar" ? `${doc.af?.code ?? ""} ${doc.af?.name ?? ""}` : `${doc.at?.code ?? ""} ${doc.at?.name ?? ""}`],
    ["Keterangan", doc.remarks ?? ""],
  ] : priced ? [
    ["Mata Uang", "Rupiah"],
    ["Kredit", `${termDays ?? 0} Hari`],
    [partyLabel, p?.name ?? "", true],
  ] : [[partyLabel, p?.name ?? "", true]];

  const rightKV: [string, string][] = dn ? dn.right.map((x) => [x.label, ascii(({
    date: tgl(doc.posting_date), no: doc.name, so: so?.name, po: so?.po_no, vehicle: doc.vehicle_no,
    driver: doc.driver_name, wh: wh("set_warehouse_id"), cust_code: p?.code,
  } as Record<string, unknown>)[x.key])] as [string, string]) : ([
    ["Tanggal", tgl(doc.posting_date ?? doc.transaction_date)],
    ["No.", doc.name],
    ...(key === "sales_invoices" ? [["No. SJ", doc.delivery_note_id__l?.name], ["No. FP", doc.faktur_pajak_no], ["No. PO", so?.po_no]] : []),
    ...(key === "delivery_notes" ? [["No. SO", so?.name], ["No. PO", so?.po_no], ["Kendaraan", doc.vehicle_no], ["Sopir", doc.driver_name]] : []),
    ...(key === "purchase_orders" ? [["Tgl. Butuh", tgl(doc.schedule_date)], ["Gudang", wh("set_warehouse_id")]] : []),
    ...(key === "purchase_receipts" ? [["No. PO", doc.purchase_order_id__l?.name], ["No. SJ Supp", doc.supplier_delivery_note], ["Gudang", wh("set_warehouse_id")]] : []),
    ...(isPay ? [["No. Ref.", doc.reference_no], ["Tgl. Ref.", tgl(doc.reference_date)]] : []),
  ] as [string, unknown][]).map(([k, v]) => [k, ascii(v)]);

  const chunks: Row[][] = [];
  for (let i = 0; i < rows.length; i += RPP) chunks.push(rows.slice(i, i + RPP));
  if (!chunks.length) chunks.push([]);

  const addrLines = wrap([company.address, company.city].filter(Boolean).join(", "), big ? 56 : 62).slice(0, 2);
  const totalQty = rows.reduce((s, r) => s + Number(r.qty || 0), 0);
  const subTotal = rows.reduce((s, r) => s + gross(r), 0);

  return chunks.map((pageRows, pi) => {
    const cv = new Canvas(W, big ? 10 : 12);
    const last = pi === chunks.length - 1;

    // ---------- kop ----------
    cv.right(0, W, title, true);
    if (big) {
      // nama perusahaan huruf tebal biasa (tanpa GROUP), alamat & telepon huruf kecil
      cv.put(0, 0, head.replace(/\s*\bGROUP\b/, "").trim(), true);
      const small = dn && !dn.showCoAddress ? [] : wrap([company.address, company.city].filter(Boolean).join(", "), 88).slice(0, 2);
      if (company.phone && (!dn || dn.showCoPhone)) small.push(`Telp. ${ascii(company.phone)}`);
      small.forEach((l, i) => cv.span(1 + i, 0, l, "small"));
    } else {
      cv.put(0, 0, head, true);
      const al = dn && !dn.showCoAddress ? [] : addrLines;
      al.forEach((l, i) => cv.put(1 + i, 0, l, true));
      if (company.phone && (!dn || dn.showCoPhone)) cv.put(1 + al.length, 0, ascii(company.phone), true);
    }
    if (doc.docstatus === 0) cv.right(3, W, "*** DRAFT - BELUM SAH ***", true);
    if (doc.docstatus === 2) cv.right(3, W, "*** DIBATALKAN ***", true);

    // ---------- data kiri ----------
    const top = big ? 4 : 5;
    const t0 = 12;
    let r = top;
    leftKV.forEach(([k, v, b], ki) => {
      cv.put(r, 0, fit(k, 11) + ": ");
      const vl = wrap(v, leftW);
      cv.put(r, 13, vl[0] ?? "", !!b);
      r++;
      if (k === partyLabel && !isPay && p) {
        // alamat lengkap + telepon + NPWP, sebanyak baris yang tersedia sebelum tabel
        // nama panjang: lanjut 1 baris (tebal)
        if (vl[1]) cv.put(r++, 13, fit(vl.slice(1).join(" "), leftW), !!b);
        const budget = t0 - r - (leftKV.length - ki - 1);
        const addr = dn && !dn.showPartyAddr ? [] : wrap([p.address, p.city].filter(Boolean).join(", "), leftW);
        const digits = (x: unknown) => String(x ?? "").replace(/\D/g, "");
        const phone = p.phone && (!dn || dn.showPartyPhone) && !digits(p.address).includes(digits(p.phone)) ? wrap(`Telp. ${ascii(p.phone)}`, leftW).slice(0, 1) : [];
        let npwp = p.npwp && (!dn || dn.showPartyNpwp) ? [`NPWP : ${ascii(p.npwp)}`] : [];
        if (addr.length + phone.length + npwp.length > budget) npwp = [];
        const room = Math.max(0, budget - phone.length - npwp.length);
        const shown = addr.slice(0, room);
        if (addr.length > room && room > 0) shown[room - 1] = fit(shown[room - 1], leftW - 1) + "~";
        for (const a of [...shown, ...phone, ...npwp]) cv.put(r++, 13, a);
      }
    });
    // ---------- data kanan ----------
    let rr = top;
    for (const [k, v] of [...rightKV, ["Lembar", `${pi + 1} / ${chunks.length}`] as [string, string]]) {
      cv.put(rr++, rightX, fit(k, rkW) + ": " + fit(v, rvW));
    }

    // ---------- tabel ----------
    cv.put(t0, 0, line(ws, "┌", "┬", "┐"));
    cv.put(t0 + 1, 0, V + cols.map((c) => fit(c.h, c.w, c.a === "r" ? "r" : "l")).join(V) + V, true);
    cv.put(t0 + 2, 0, line(ws, "├", "┼", "┤"));
    for (let i = 0; i < RPP; i++) {
      const row = pageRows[i];
      cv.put(t0 + 3 + i, 0, V + cols.map((c) => (row ? fit(c.v(row, pi * RPP + i), c.w, c.a) : " ".repeat(c.w))).join(V) + V);
    }
    const tb = t0 + 3 + RPP;          // baris garis bawah tabel
    cv.put(tb, 0, line(ws, "└", "┴", "┘"));

    if (!last) {
      cv.right(tb + 2, W, `Bersambung ke lembar ${pi + 2} ...`);
      return cv;
    }

    // ---------- bawah ----------
    const bottom = tb + 1;
    if (dn) { if (dn.totalQty && cols.indexOf(qty) > 0) underBox(cv, tb, ws, cols.indexOf(qty), ascii(dn.totalQtyLabel) + " ", n0(totalQty)); }
    else if (!isPay) underBox(cv, tb, ws, cols.indexOf(qty), "Total Kuantitas ", n0(totalQty));
    else underBox(cv, tb, ws, cols.length - 1, "Total Rp ", n2(doc.paid_amount));

    if (priced) {
      // kotak total menyambung langsung ke tabel (di bawah kolom Diskon + Jumlah)
      hangBox(cv, tb, ws, cols.length - 2, [
        ["Sub Total Rp", n2(subTotal), false],
        ["Diskon Rp", n2(subTotal - Number(doc.net_total || 0)), false],
        [`PPN ${n0(doc.ppn_percent)}% Rp`, n2(doc.tax_amount), false],
        ["Total Rp", n2(doc.grand_total), true],
      ]);
      // terbilang
      const words = wrap(terbilangAscii(Number(doc.grand_total || 0)), 38);
      cv.put(bottom + 3, 0, "Terbilang :", true);
      words.slice(0, 3).forEach((w, i) => cv.put(bottom + 4 + i, 0, w));
    }

    if (key === "sales_invoices") {
      cv.center(bottom + 2, 40, 17, signer, true);
      cv.put(bottom + 8, 40, "(" + " ".repeat(15) + ")");
      if (company.bank_account_no) {
        cv.put(bottom + 7, 0, "Pembayaran ditransfer ke rekening :");
        cv.put(bottom + 8, 0, head, true);
        cv.put(bottom + 9, 0, ascii([company.bank_name, company.bank_account_name].filter(Boolean).join(". ")), true);
        cv.put(bottom + 10, 0, ascii(company.bank_account_no), true);
      }
    } else if (key === "purchase_orders") {
      cv.put(bottom + 7, 0, "Cantumkan No. PO pada SJ & invoice. Sertakan CoA bahan baku.");
      if (doc.remarks) cv.put(bottom + 8, 0, "Ket.: " + ascii(doc.remarks).slice(0, 88));
      signs(cv, bottom + 9, ["Supplier", signer]);
    } else if (isPay) {
      const words = wrap(terbilangAscii(Number(doc.paid_amount || 0)), 60);
      cv.put(bottom + 3, 0, "Terbilang :", true);
      words.slice(0, 2).forEach((w, i) => cv.put(bottom + 4 + i, 0, w));
      signs(cv, bottom + 7, [doc.payment_type === "Bayar" ? "Penerima" : "Penyetor", "Kasir", signer]);
    } else if (dn) {
      const nl = wrap(dn.note, big ? 46 : 54).slice(0, 2);
      nl.forEach((w, i) => cv.put(bottom + i, 0, w));
      if (dn.showRemarks && doc.remarks) cv.put(bottom + nl.length, 0, "Ket.: " + ascii(doc.remarks).slice(0, 48));
      const sg = dn.signs.map((x) => ascii(x.replace(/\{perusahaan\}/gi, signer)));
      if (sg.length) signs(cv, Math.min(bottom + 4, LINES - 7), sg);
    } else {
      const note = key === "delivery_notes"
        ? "Barang telah diterima dalam keadaan baik dan jumlah yang benar."
        : "Bahan baku/kemas berstatus karantina sampai dinyatakan lulus QC.";
      wrap(note, big ? 46 : 54).forEach((w, i) => cv.put(bottom + i, 0, w));
      if (doc.remarks) cv.put(bottom + 2, 0, "Ket.: " + ascii(doc.remarks).slice(0, 48));
      signs(cv, bottom + 4, key === "delivery_notes" ? ["Penerima", "Sopir", signer] : ["Pengirim", "Penerima Gudang", "QC"]);
    }
    return cv;
  });
}

function signs(cv: Canvas, r: number, labels: string[]) {
  const w = Math.min(24, Math.floor((cv.w - 2 * (labels.length + 1)) / labels.length));
  const gap = Math.floor((cv.w - labels.length * w) / (labels.length + 1));
  labels.forEach((l, i) => {
    const x = gap + i * (w + gap);
    cv.center(r, x, w, l, true);
    cv.put(r + 5, x, "(" + " ".repeat(w - 2) + ")");
  });
}

// terbilang (salinan ringkas, tanpa huruf kapital khusus)
function terbilangAscii(n: number): string {
  const s = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
  const f = (x: number): string => {
    x = Math.floor(x);
    if (x < 12) return s[x];
    if (x < 20) return `${f(x - 10)} belas`;
    if (x < 100) return `${f(x / 10)} puluh ${f(x % 10)}`;
    if (x < 200) return `seratus ${f(x - 100)}`;
    if (x < 1000) return `${f(x / 100)} ratus ${f(x % 100)}`;
    if (x < 2000) return `seribu ${f(x - 1000)}`;
    if (x < 1e6) return `${f(x / 1000)} ribu ${f(x % 1000)}`;
    if (x < 1e9) return `${f(x / 1e6)} juta ${f(x % 1e6)}`;
    if (x < 1e12) return `${f(x / 1e9)} miliar ${f(x % 1e9)}`;
    return `${f(x / 1e12)} triliun ${f(x % 1e12)}`;
  };
  const out = n === 0 ? "nol" : f(Math.abs(n));
  return (out.replace(/\s+/g, " ").trim() + " rupiah").replace(/^./, (c) => c.toUpperCase());
}

// --------------------------- keluaran ---------------------------------
// Pemetaan Unicode -> PC437
const CP437: Record<string, number> = {
  "─": 0xc4, "│": 0xb3, "┌": 0xda, "┐": 0xbf, "└": 0xc0, "┘": 0xd9,
  "├": 0xc3, "┤": 0xb4, "┬": 0xc2, "┴": 0xc1, "┼": 0xc5,
};
const ESC = 0x1b;

export type EscOpts = {
  nlq?: boolean;      // true: Near Letter Quality (tajam), false: Draft (cepat)
  dark?: boolean;     // true: cetak dobel (double-strike) supaya huruf lebih hitam
  topMm?: number;     // geser cetakan ke bawah (mm) dari posisi awal kertas
  roman?: boolean;    // huruf Roman (berkait) alih-alih Sans Serif
};

/** Byte ESC/P siap kirim ke printer Epson LX-310 (atau dot-matrix ESC/P lain). */
export function toEscP(pages: Canvas[], opts: EscOpts = {}): Uint8Array {
  const { nlq = true, dark = false, topMm = 0, roman = false } = opts;
  const out: number[] = [];
  const cmd = (...b: number[]) => out.push(...b);
  cmd(ESC, 0x40);                 // ESC @  reset (kembali ke setelan default panel printer)
  // Setelan default printer bisa saja "condensed" (huruf rapat): matikan semua secara eksplisit.
  cmd(ESC, 0x21, 0x01);           // ESC ! 1  master select: 12 cpi, tanpa condensed/lebar ganda/tebal
  cmd(0x12);                      // DC2      batalkan condensed (SI)
  cmd(ESC, 0x57, 0);              // ESC W 0  lebar ganda mati
  cmd(ESC, 0x77, 0);              // ESC w 0  tinggi ganda mati
  cmd(ESC, 0x54);                 // ESC T     batalkan superscript/subscript
  cmd(ESC, 0x2d, 0);              // ESC - 0  garis bawah mati
  cmd(ESC, 0x6c, 0);              // ESC l 0  margin kiri = 0
  cmd(ESC, 0x78, nlq ? 1 : 0);    // ESC x  NLQ / Draft
  cmd(ESC, 0x6b, roman ? 0 : 1);  // ESC k  huruf NLQ: 0 Roman, 1 Sans Serif
  cmd(ESC, 0x74, 1);              // ESC t 1 tabel karakter grafis (PC437)
  cmd(ESC, 0x52, 0);              // ESC R 0 karakter internasional USA
  cmd(ESC, 0x4d);                 // ESC M  12 cpi (Elite) -> 96 kolom
  cmd(ESC, 0x30);                 // ESC 0  spasi baris 1/8 inci -> 44 baris
  cmd(ESC, 0x43, LINES);          // ESC C n panjang halaman = 44 baris (5,5 inci); posisi saat ini = awal halaman
  cmd(ESC, 0x4f);                 // ESC O  tanpa lompat perforasi
  cmd(ESC, dark ? 0x47 : 0x48);   // ESC G / ESC H  double-strike on/off
  const shift = Math.max(0, Math.min(60, Math.round((topMm / 25.4) * 216)));
  pages.forEach((cv) => {
    cmd(ESC, cv.cpi === 10 ? 0x50 : 0x4d); // ESC P 10 cpi (80 kolom) / ESC M 12 cpi (96 kolom)
    if (shift) cmd(ESC, 0x4a, shift);  // ESC J n  maju n/216 inci
    let last = LINES - 1;
    while (last > 0 && cv.ch[last].every((c) => c === " ") && !cv.spans[last]) last--;
    const unit = 60 / cv.cpi;       // 1 kolom = n/60 inci (untuk ESC $)
    for (let r = 0; r <= last; r++) {
      // buang spasi di akhir baris supaya lebih cepat
      let end = cv.w;
      while (end > 0 && cv.ch[r][end - 1] === " ") end--;
      let bold = false;
      for (let c = 0; c < end; c++) {
        const b = cv.bold[r][c] && cv.ch[r][c] !== " ";
        if (b !== bold) { cmd(ESC, b ? 0x45 : 0x46); bold = b; }
        const ch = cv.ch[r][c];
        cmd(CP437[ch] ?? (ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 0x3f));
      }
      if (bold) cmd(ESC, 0x46);
      const sp = cv.spans[r];
      if (sp?.length) {
        if (end > 0) cmd(0x0d);                     // kembali ke kiri, cetak span di baris yang sama
        for (const s of sp) {
          const pos = Math.round(s.col * unit);
          cmd(ESC, 0x24, pos & 0xff, pos >> 8);     // ESC $ posisi mendatar absolut
          if (s.style === "big") cmd(ESC, 0x57, 1, ESC, 0x77, 1, ESC, 0x45);  // lebar & tinggi ganda, tebal
          else if (s.style === "wide") cmd(ESC, 0x4d, ESC, 0x57, 1, ESC, 0x45); // 12 cpi lebar ganda (6 cpi), tebal
          else cmd(0x0f);                             // SI condensed
          for (const ch of s.text) cmd(ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 0x3f);
          if (s.style === "big") cmd(ESC, 0x57, 0, ESC, 0x77, 0, ESC, 0x46);
          else if (s.style === "wide") cmd(ESC, 0x57, 0, ESC, 0x46, ESC, cv.cpi === 10 ? 0x50 : 0x4d);
          else cmd(0x12);                             // DC2 batal condensed
        }
      }
      cmd(0x0d, 0x0a);
    }
    cmd(0x0c);                    // form feed -> awal lembar berikutnya
  });
  cmd(ESC, 0x40);
  return Uint8Array.from(out);
}

/** Lembar uji posisi: bingkai penuh 96 x 44, penggaris kolom & nomor baris. */
export function buildTestPage(): Canvas[] {
  const cv = new Canvas();
  cv.put(0, 0, "┌" + H.repeat(COLS - 2) + "┐");
  cv.put(LINES - 1, 0, "└" + H.repeat(COLS - 2) + "┘");
  for (let r = 1; r < LINES - 1; r++) { cv.put(r, 0, V); cv.put(r, COLS - 1, V); }
  let ruler = "";
  for (let c = 1; c < COLS - 1; c++) ruler += c % 10 === 0 ? String((c / 10) % 10) : c % 5 === 0 ? "+" : ".";
  cv.put(1, 1, ruler);
  for (let r = 2; r < LINES - 1; r++) cv.put(r, 2, String(r + 1).padStart(2, "0"));
  cv.center(10, 0, COLS, "LEMBAR UJI POSISI - SJA ERP", true);
  cv.center(12, 0, COLS, "96 kolom x 44 baris  |  12 cpi  |  spasi 1/8 inci", false);
  cv.center(14, 0, COLS, "Bingkai harus utuh di dalam kertas: lebar 20,3 cm, tinggi 14,0 cm.", false);
  cv.center(15, 0, COLS, "Ukur jarak garis atas ke sobekan kertas, dan garis kiri ke tepi kertas.", false);
  cv.center(17, 0, COLS, "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 Rp.,-:/()", true);
  return [cv];
}

/** Teks polos (untuk pratinjau/salin) */
export function toText(pages: Canvas[]) {
  return pages.map((cv) => cv.ch.map((l, r) => {
    const line = [...l];
    for (const sp of cv.spans[r] ?? []) {
      const t = sp.style === "small" ? sp.text : sp.text.split("").join(" ");
      for (let i = 0; i < t.length; i++) line[sp.col + i] = t[i];
    }
    return line.join("").replace(/\s+$/, "");
  }).join("\n")).join("\n\f\n");
}

export type { Canvas };
