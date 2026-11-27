"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, RotateCcw, Save, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/format";
import { Alert, Button, Card, Input, PageHeader, Textarea } from "@/components/ui";
import { usePerms } from "@/components/perms";
import { DmPages } from "@/components/dotmatrix-print";
import { buildPages } from "@/lib/escp";
import { SAMPLE_COMPANY, sampleData } from "@/lib/print-design";
import {
  DN_COLS, DN_MAX_RIGHT, DN_MAX_ROWS, DN_MIN_ROWS, DN_RIGHT, defaultDn, dnColWidths, dnWidth, mergeDn,
  type DnCfg, type DnColKey, type DnRightKey,
} from "@/lib/dm-layout";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const DOCTYPE = "delivery_notes";

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-2 p-3">
      <div className="text-sm font-semibold">{title}</div>
      {children}
    </Card>
  );
}
function Chk({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}
function Num({ value, onChange, min, max, className = "w-16" }: { value: number; onChange: (v: number) => void; min: number; max: number; className?: string }) {
  return (
    <input type="number" min={min} max={max} step={1} value={value}
      onChange={(e) => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }}
      className={`h-8 rounded-md border border-zinc-200 bg-white px-2 text-sm ${className}`} />
  );
}
const selCls = "h-8 rounded-md border border-zinc-200 bg-white px-2 text-sm";

export default function DmLayoutPage() {
  const sb = supabaseBrowser();
  const { can } = usePerms();
  const canEdit = can("print_designs", "write");
  const [cfg, setCfg] = useState<DnCfg>(defaultDn());
  const [saved, setSaved] = useState<string>("");
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [company, setCompany] = useState<Row>(SAMPLE_COMPANY);
  const [sample, setSample] = useState<{ doc: Row; rows: Row[] } | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await sb.from("dm_layouts").select("config").eq("doctype", DOCTYPE).maybeSingle();
      if (error) setMsg({ kind: "error", text: errMsg(error) });
      const c = mergeDn(data?.config);
      setCfg(c); setSaved(JSON.stringify(c)); setLoaded(true);
      const co = await sb.from("companies").select("*").order("created_at").limit(1).maybeSingle();
      if (co.data) setCompany(co.data as Row);
      // contoh data: Surat Jalan terakhir (bila ada), selain itu data contoh
      const dn = await sb.from("delivery_notes").select("id").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (dn.data) {
        const { loadPrintData } = await import("@/lib/print-data");
        const { DOCTYPES } = await import("@/lib/doctypes");
        const dt = DOCTYPES.find((d) => d.key === DOCTYPE)!;
        try { const r = await loadPrintData(sb, dt, dn.data.id); if (r.doc) setSample({ doc: r.doc, rows: r.rows }); } catch { /* pakai contoh */ }
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (f: (c: DnCfg) => void) => setCfg((c) => { const n = structuredClone(c); f(n); return n; });
  const widths = dnColWidths(cfg);
  const W = dnWidth(cfg);
  const dirty = loaded && JSON.stringify(cfg) !== saved;

  const [useSample, setUseSample] = useState(false);
  const data = !useSample && sample ? sample : { ...sampleData(DOCTYPE), doc: { ...sampleData(DOCTYPE).doc, vehicle_no: "L 1234 AB", driver_name: "Budi", remarks: "Contoh keterangan" } };
  const pages = useMemo(() => {
    try { return widths.ok ? buildPages(DOCTYPE, data.doc, data.rows, company, cfg) : null; } catch { return null; }
  }, [cfg, data, company, widths.ok]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (!widths.ok) return setMsg({ kind: "error", text: "Kolom tabel terlalu lebar. Kurangi lebar atau hapus kolom." });
    const { error } = await sb.from("dm_layouts").upsert({ doctype: DOCTYPE, config: cfg, updated_at: new Date().toISOString() });
    if (error) return setMsg({ kind: "error", text: errMsg(error) });
    setSaved(JSON.stringify(cfg));
    setMsg({ kind: "success", text: "Pengaturan cetak Surat Jalan tersimpan. Cetakan LX-310 berikutnya memakai tata letak ini." });
  }

  const moveCol = (i: number, d: number) => upd((c) => { const j = i + d; if (j < 0 || j >= c.cols.length) return; [c.cols[i], c.cols[j]] = [c.cols[j], c.cols[i]]; });
  const moveRight = (i: number, d: number) => upd((c) => { const j = i + d; if (j < 0 || j >= c.right.length) return; [c.right[i], c.right[j]] = [c.right[j], c.right[i]]; });
  const freeCols = DN_COLS.filter((d) => !cfg.cols.some((c) => c.key === d.key));
  const freeRight = DN_RIGHT.filter((d) => !cfg.right.some((c) => c.key === d.key));

  return (
    <div className="pb-10">
      <PageHeader title="Pengaturan Cetak LX-310 – Surat Jalan"
        sub="Tata letak cetak mode teks dot-matrix (Epson LX-310, kertas ½ continuous form 9,5 × 5,5 inci). Ukuran dalam jumlah huruf dan baris.">
        <Link href="/print-designs"><Button variant="outline"><ArrowLeft size={14} /> Desain Cetakan</Button></Link>
        {canEdit && <Button variant="outline" onClick={() => { if (confirm("Kembalikan ke tata letak bawaan?")) setCfg(defaultDn()); }}><RotateCcw size={14} /> Bawaan</Button>}
        {canEdit && <Button variant="primary" onClick={save} disabled={!dirty}><Save size={14} /> Simpan</Button>}
      </PageHeader>

      {msg && <div className="mb-3"><Alert kind={msg.kind} onClose={() => setMsg(null)}>{msg.text}</Alert></div>}
      {!canEdit && <div className="mb-3"><Alert kind="info">Anda hanya bisa melihat. Mengubah butuh izin tulis Desain Cetakan.</Alert></div>}

      <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
        <fieldset disabled={!canEdit} className="space-y-3">
          <Sec title="Umum">
            <label className="block text-xs text-zinc-500">Judul dokumen
              <Input value={cfg.title} onChange={(e) => upd((c) => { c.title = e.target.value; })} />
            </label>
            <label className="block text-xs text-zinc-500">Ukuran huruf
              <select className={`${selCls} w-full`} value={cfg.cpi} onChange={(e) => upd((c) => { c.cpi = Number(e.target.value) === 12 ? 12 : 10; })}>
                <option value={10}>Besar – 10 cpi (80 huruf per baris)</option>
                <option value={12}>Kecil – 12 cpi (96 huruf per baris)</option>
              </select>
            </label>
            <div className="flex items-center gap-2 text-sm">Baris barang per lembar
              <Num value={cfg.rowsPerPage} min={DN_MIN_ROWS} max={DN_MAX_ROWS} onChange={(v) => upd((c) => { c.rowsPerPage = v; })} />
            </div>
            <div className="text-[11px] text-zinc-400">Lebih dari jumlah ini, barang lanjut ke lembar berikutnya.</div>
          </Sec>

          <Sec title="Kop perusahaan">
            <Chk checked={cfg.showCoAddress} onChange={(v) => upd((c) => { c.showCoAddress = v; })} label="Tampilkan alamat perusahaan" />
            <Chk checked={cfg.showCoPhone} onChange={(v) => upd((c) => { c.showCoPhone = v; })} label="Tampilkan telepon perusahaan" />
          </Sec>

          <Sec title="Data pelanggan (kiri)">
            <label className="block text-xs text-zinc-500">Label (maks. 11 huruf)
              <Input maxLength={11} value={cfg.partyLabel} onChange={(e) => upd((c) => { c.partyLabel = e.target.value; })} />
            </label>
            <Chk checked={cfg.showPartyAddr} onChange={(v) => upd((c) => { c.showPartyAddr = v; })} label="Alamat pelanggan" />
            <Chk checked={cfg.showPartyPhone} onChange={(v) => upd((c) => { c.showPartyPhone = v; })} label="Telepon pelanggan" />
            <Chk checked={cfg.showPartyNpwp} onChange={(v) => upd((c) => { c.showPartyNpwp = v; })} label="NPWP pelanggan" />
          </Sec>

          <Sec title={`Data dokumen (kanan) – maks. ${DN_MAX_RIGHT} baris`}>
            {cfg.right.map((r, i) => (
              <div key={r.key} className="flex items-center gap-1.5">
                <Input className="flex-1" maxLength={10} value={r.label} onChange={(e) => upd((c) => { c.right[i].label = e.target.value; })} />
                <span className="w-24 truncate text-[11px] text-zinc-400">{DN_RIGHT.find((x) => x.key === r.key)?.label}</span>
                <button type="button" className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30" disabled={i === 0} onClick={() => moveRight(i, -1)}><ArrowUp size={13} /></button>
                <button type="button" className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30" disabled={i === cfg.right.length - 1} onClick={() => moveRight(i, 1)}><ArrowDown size={13} /></button>
                <button type="button" className="rounded p-1 text-red-600 hover:bg-red-50" onClick={() => upd((c) => { c.right.splice(i, 1); })}><X size={13} /></button>
              </div>
            ))}
            {freeRight.length > 0 && cfg.right.length < DN_MAX_RIGHT && (
              <select className={`${selCls} w-full`} value="" onChange={(e) => { const k = e.target.value as DnRightKey; if (k) upd((c) => { c.right.push({ key: k, label: DN_RIGHT.find((x) => x.key === k)!.label }); }); }}>
                <option value="">+ Tambah data…</option>
                {freeRight.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </select>
            )}
            <div className="text-[11px] text-zinc-400">Baris “Lembar 1 / 1” selalu dicetak paling bawah. Label maks. 10 huruf.</div>
          </Sec>

          <Sec title={`Kolom tabel – lebar total ${W} huruf`}>
            {cfg.cols.map((c, i) => (
              <div key={c.key} className="grid grid-cols-[1fr_58px_auto] items-center gap-1.5 rounded-md border border-zinc-200 p-1.5">
                <div>
                  <Input value={c.h} onChange={(e) => upd((x) => { x.cols[i].h = e.target.value; })} />
                  <div className="mt-0.5 text-[10px] text-zinc-400">{DN_COLS.find((d) => d.key === c.key)?.label}</div>
                </div>
                {i === widths.flex
                  ? <div className={`text-center text-xs ${widths.ok ? "text-zinc-500" : "font-semibold text-red-600"}`} title="Lebar otomatis (sisa)">{widths.ws[i]} auto</div>
                  : <Num className="w-14" value={c.w} min={1} max={60} onChange={(v) => upd((x) => { x.cols[i].w = v; })} />}
                <div className="flex items-center">
                  <select className="h-7 rounded border border-zinc-200 bg-white px-0.5 text-[11px]" title="Rata" value={c.a ?? (c.key === "qty" || c.key === "no" ? "r" : "l")}
                    onChange={(e) => upd((x) => { x.cols[i].a = e.target.value as "l" | "r" | "c"; })}>
                    <option value="l">Kiri</option><option value="c">Tengah</option><option value="r">Kanan</option>
                  </select>
                  <button type="button" className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30" disabled={i === 0} onClick={() => moveCol(i, -1)}><ArrowUp size={13} /></button>
                  <button type="button" className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30" disabled={i === cfg.cols.length - 1} onClick={() => moveCol(i, 1)}><ArrowDown size={13} /></button>
                  <button type="button" className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30" disabled={cfg.cols.length <= 1} onClick={() => upd((x) => { x.cols.splice(i, 1); })}><X size={13} /></button>
                </div>
              </div>
            ))}
            {!widths.ok && <div className="text-xs font-semibold text-red-600">Kolom terlalu lebar: kurangi lebar kolom lain atau pakai huruf kecil (12 cpi).</div>}
            {freeCols.length > 0 && (
              <select className={`${selCls} w-full`} value="" onChange={(e) => { const k = e.target.value as DnColKey; if (!k) return; const d = DN_COLS.find((x) => x.key === k)!; upd((c) => { c.cols.push({ key: k, h: d.h, w: d.w || 10, ...(d.a ? { a: d.a } : {}) }); }); }}>
                <option value="">+ Tambah kolom…</option>
                {freeCols.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </select>
            )}
            <div className="text-[11px] text-zinc-400">Lebar dalam jumlah huruf. Nama Barang otomatis memakai sisa lebar (tanpa Nama Barang, kolom terakhir yang melebar).</div>
          </Sec>

          <Sec title="Bawah tabel">
            <Chk checked={cfg.totalQty} onChange={(v) => upd((c) => { c.totalQty = v; })} label="Kotak total kuantitas (di bawah kolom Kuant.)" />
            {cfg.totalQty && (
              <Input value={cfg.totalQtyLabel} onChange={(e) => upd((c) => { c.totalQtyLabel = e.target.value; })} placeholder="Tulisan di depan kotak" />
            )}
            <label className="block text-xs text-zinc-500">Catatan (maks. 2 baris tercetak)
              <Textarea rows={2} value={cfg.note} onChange={(e) => upd((c) => { c.note = e.target.value; })} />
            </label>
            <Chk checked={cfg.showRemarks} onChange={(v) => upd((c) => { c.showRemarks = v; })} label="Cetak keterangan dokumen (Ket.:)" />
          </Sec>

          <Sec title="Tanda tangan (maks. 4)">
            {cfg.signs.map((s, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <Input value={s} maxLength={24} onChange={(e) => upd((c) => { c.signs[i] = e.target.value; })} />
                <button type="button" className="rounded p-1 text-red-600 hover:bg-red-50" onClick={() => upd((c) => { c.signs.splice(i, 1); })}><X size={13} /></button>
              </div>
            ))}
            {cfg.signs.length < 4 && <Button variant="outline" onClick={() => upd((c) => { c.signs.push("Nama"); })}><Plus size={13} /> Tambah kotak tanda tangan</Button>}
            <div className="text-[11px] text-zinc-400">Tulis <code>{"{perusahaan}"}</code> untuk nama perusahaan.</div>
          </Sec>
        </fieldset>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
            <span className="font-semibold text-zinc-700">Pratinjau</span>
            {sample && (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={useSample} onChange={(e) => setUseSample(e.target.checked)} /> Pakai data contoh (bukan Surat Jalan terakhir)
              </label>
            )}
            {dirty && <span className="text-amber-600">Belum disimpan</span>}
          </div>
          <div className="overflow-x-auto rounded-md bg-zinc-200">
            {pages ? <DmPages pages={pages} /> : <div className="p-6 text-sm text-red-600">Tata letak belum valid.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
