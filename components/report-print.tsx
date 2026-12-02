"use client";
// =====================================================================
// Format cetak laporan (A4): kop perusahaan, judul, periode/filter,
// tabel rapat bergaris, nomor halaman, waktu cetak & tanda tangan.
// Dipakai oleh semua laporan (Report & FinReport).
// =====================================================================
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { usePerms } from "@/components/perms";
import { Button } from "@/components/ui";

type Row = Record<string, unknown>;
export type PrintOpts = { orient: "portrait" | "landscape"; signs: boolean; size: "A4" | "F4" };

let companyP: Promise<Row | null> | null = null;
function loadCompany() {
  companyP ??= Promise.resolve(supabaseBrowser().from("companies").select("*").order("created_at").limit(1).maybeSingle())
    .then(({ data }) => (data as Row) ?? null, () => null);
  return companyP;
}

const LS = "sja.report.print";
export function usePrintOpts(defOrient: PrintOpts["orient"] = "portrait") {
  const [o, setO] = useState<PrintOpts>({ orient: defOrient, signs: false, size: "A4" });
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(LS) || "{}"); setO((x) => ({ ...x, signs: !!s.signs, size: s.size === "F4" ? "F4" : "A4" })); } catch { /* abaikan */ }
  }, []);
  const set = (p: Partial<PrintOpts>) => setO((x) => {
    const n = { ...x, ...p };
    try { localStorage.setItem(LS, JSON.stringify({ signs: n.signs, size: n.size })); } catch { /* abaikan */ }
    return n;
  });
  return [o, set] as const;
}

/** Tombol Cetak + pilihan kertas/arah/tanda tangan (tidak ikut tercetak). */
export function PrintControls({ opts, set }: { opts: PrintOpts; set: (p: Partial<PrintOpts>) => void }) {
  const sel = "h-8 rounded-md border border-zinc-200 bg-white px-1.5 text-xs";
  return (
    <div className="no-print flex flex-wrap items-center gap-1.5">
      <select className={sel} value={opts.size} onChange={(e) => set({ size: e.target.value as PrintOpts["size"] })} title="Ukuran kertas">
        <option value="A4">A4</option><option value="F4">F4 / Folio</option>
      </select>
      <select className={sel} value={opts.orient} onChange={(e) => set({ orient: e.target.value as PrintOpts["orient"] })} title="Arah kertas">
        <option value="portrait">Tegak</option><option value="landscape">Mendatar</option>
      </select>
      <label className="flex h-8 items-center gap-1 text-xs text-zinc-600">
        <input type="checkbox" checked={opts.signs} onChange={(e) => set({ signs: e.target.checked })} /> Tanda tangan
      </label>
      <Button variant="outline" onClick={() => window.print()}><Printer size={14} /> Cetak</Button>
    </div>
  );
}

/** CSS cetak: sembunyikan aplikasi, tampilkan laporan rapat bergaris. */
export function PrintStyle({ opts }: { opts: PrintOpts }) {
  // mode gelap membalik palet warna -> matikan sementara saat mencetak
  useEffect(() => {
    let was = false;
    const before = () => { was = document.documentElement.classList.contains("dark"); document.documentElement.classList.remove("dark"); };
    const after = () => { if (was) document.documentElement.classList.add("dark"); };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);
  const size = opts.size === "F4" ? "215mm 330mm" : "A4";
  return (
    <style>{`
@media print {
  @page { size: ${size} ${opts.orient}; margin: 12mm 10mm 14mm; }
  html, body { background: #fff !important; color: #000 !important; }
  main { padding: 0 !important; }
  .rp-doc { font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #000; padding: 0 !important; }
  .rp-doc .no-print, .rp-doc [role="alert"] { display: none !important; }
  .rp-doc > div, .rp-doc .rp-card { border: none !important; box-shadow: none !important; background: none !important; overflow: visible !important; border-radius: 0 !important; }
  .rp-doc table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  .rp-doc th, .rp-doc td { border: 0.5pt solid #000 !important; padding: 1mm 1.5mm !important; color: #000 !important; background: none !important; font-size: 8pt !important; line-height: 1.25 !important; }
  .rp-doc th { white-space: normal !important; vertical-align: bottom; }
  .rp-doc td { vertical-align: top; }
  .rp-doc .rp-nw { white-space: nowrap !important; }
  .rp-doc .rp-summary { width: auto !important; min-width: 90mm; margin-bottom: 4mm; }
  .rp-doc thead { display: table-header-group; }
  .rp-doc thead th { background: #e5e5e5 !important; font-weight: 700; text-transform: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rp-doc tfoot td { font-weight: 700; }
  .rp-doc tr { break-inside: avoid; }
  .rp-doc a { color: #000 !important; text-decoration: none !important; }
  .rp-doc .line-through { text-decoration: line-through; }
  .rp-pagehead + * { margin-top: 0 !important; }
}`}</style>
  );
}

/** Kop laporan (hanya saat dicetak). */
export function PrintHead({ title, sub, info = [] }: { title: string; sub?: string; info?: string[] }) {
  const [co, setCo] = useState<Row | null>(null);
  useEffect(() => { loadCompany().then(setCo); }, []);
  const addr = [co?.address, co?.city].filter(Boolean).join(", ");
  return (
    <div className="rp-pagehead hidden print:block" style={{ marginBottom: "4mm" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderBottom: "1.2pt solid #000", paddingBottom: "2mm" }}>
        <div>
          <div style={{ fontSize: "12pt", fontWeight: 700 }}>{String(co?.print_name || co?.name || "")}</div>
          {addr && <div style={{ fontSize: "8pt" }}>{addr}</div>}
          {!!co?.phone && <div style={{ fontSize: "8pt" }}>Telp. {String(co.phone)}</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "13pt", fontWeight: 700, textTransform: "uppercase" }}>{title}</div>
          {sub && <div style={{ fontSize: "9pt" }}>{sub}</div>}
        </div>
      </div>
      {info.length > 0 && <div style={{ fontSize: "8pt", marginTop: "1.5mm" }}>{info.join("  ·  ")}</div>}
    </div>
  );
}

/** Kaki laporan: waktu cetak + tanda tangan (hanya saat dicetak). */
export function PrintFoot({ opts }: { opts: PrintOpts }) {
  const { email } = usePerms();
  const [now, setNow] = useState("");
  useEffect(() => {
    const upd = () => setNow(new Date().toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }));
    upd();
    window.addEventListener("beforeprint", upd);
    return () => window.removeEventListener("beforeprint", upd);
  }, []);
  return (
    <div className="hidden print:block" style={{ marginTop: "5mm", fontSize: "8pt", breakInside: "avoid" }}>
      {opts.signs && (
        <div style={{ display: "flex", justifyContent: "space-around", margin: "6mm 0 4mm", textAlign: "center" }}>
          {["Dibuat oleh", "Diperiksa oleh", "Disetujui oleh"].map((s) => (
            <div key={s} style={{ width: "45mm" }}>
              <div>{s}</div>
              <div style={{ height: "18mm" }} />
              <div style={{ borderTop: "0.5pt solid #000", paddingTop: "1mm" }}>(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ color: "#444" }}>Dicetak {now}{email ? ` oleh ${email}` : ""}</div>
    </div>
  );
}
