"use client";
import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errMsg, number, rupiah, tanggal, localISO } from "@/lib/format";
import { Alert, Button, Card, Input, PageHeader, Td, Th } from "@/components/ui";
import { PrintControls, PrintFoot, PrintHead, PrintStyle, usePrintOpts } from "@/components/report-print";
import { monthStart } from "@/lib/report-helpers";

type Row = Record<string, unknown>;
type Line = { id: string; code: string; name: string; area: string; target: number; n: number; dpp: number; total: number; ar: number; pct: number | null };

/** Jumlah bulan (boleh pecahan) dalam periode, untuk menghitung target periode. */
function months(from: string, to: string) {
  const a = new Date(from), b = new Date(to);
  if (!(a <= b)) return 0;
  let m = 0;
  const d = new Date(a.getFullYear(), a.getMonth(), 1);
  while (d <= b) {
    const y = d.getFullYear(), mo = d.getMonth();
    const days = new Date(y, mo + 1, 0).getDate();
    const s = Math.max(a.getTime(), new Date(y, mo, 1).getTime());
    const e = Math.min(b.getTime(), new Date(y, mo, days).getTime());
    m += (Math.round((e - s) / 86400000) + 1) / days;
    d.setMonth(mo + 1);
  }
  return m;
}

export default function SalesTarget() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(localISO());
  const [sp, setSp] = useState<Row[]>([]);
  const [inv, setInv] = useState<Row[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [popts, setPopts] = usePrintOpts("portrait");

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      const sb = supabaseBrowser();
      const [a, b] = await Promise.all([
        sb.from("sales_persons").select("id,code,name,area,monthly_target,disabled").order("code"),
        sb.from("v_sales_invoices").select("sales_person_id,net_total,grand_total,outstanding_amount")
          .eq("is_opening", false).gte("posting_date", from).lte("posting_date", to).limit(10000),
      ]);
      setErr(a.error ? errMsg(a.error) : b.error ? errMsg(b.error) : "");
      setSp((a.data as Row[]) ?? []);
      setInv((b.data as Row[]) ?? []);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [from, to]);

  const mo = months(from, to);
  const lines = useMemo(() => {
    const m = new Map<string, Line>();
    const blank = (id: string, r?: Row): Line => ({
      id, code: String(r?.code ?? ""), name: String(r?.name ?? "(Tanpa salesman)"), area: String(r?.area ?? ""),
      target: Number(r?.monthly_target ?? 0) * mo, n: 0, dpp: 0, total: 0, ar: 0, pct: null,
    });
    for (const r of sp) if (!r.disabled) m.set(String(r.id), blank(String(r.id), r));
    for (const r of inv) {
      const k = String(r.sales_person_id ?? "");
      let l = m.get(k);
      if (!l) { l = blank(k, sp.find((x) => x.id === r.sales_person_id)); m.set(k, l); }
      l.n += 1; l.dpp += Number(r.net_total ?? 0); l.total += Number(r.grand_total ?? 0); l.ar += Number(r.outstanding_amount ?? 0);
    }
    const out = [...m.values()];
    for (const l of out) l.pct = l.target > 0 ? (l.dpp / l.target) * 100 : null;
    return out.sort((a, b) => b.dpp - a.dpp);
  }, [sp, inv, mo]);
  const sum = (f: (l: Line) => number) => lines.reduce((s, l) => s + f(l), 0);
  const tT = sum((l) => l.target), tD = sum((l) => l.dpp);

  function csv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Kode", "Tenaga Penjualan", "Area", "Jml. Faktur", "Target", "Realisasi (DPP)", "Pencapaian %", "Total Faktur", "Piutang"],
      ...lines.map((l) => [l.code, l.name, l.area, l.n, l.target, l.dpp, l.pct?.toFixed(1) ?? "", l.total, l.ar])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }));
    a.download = "Pencapaian Target Sales.csv";
    a.click();
  }

  return (
    <div className="rp-doc pb-10">
      <PrintStyle opts={popts} />
      <div className="no-print">
        <PageHeader title="Pencapaian Target Tenaga Penjualan" sub={loading ? "Memuat…" : `Target periode = target bulanan × ${number(Math.round(mo * 100) / 100)} bulan`}>
          <Button variant="outline" onClick={csv}><Download size={14} /> Export CSV</Button>
          <PrintControls opts={popts} set={setPopts} />
        </PageHeader>
      </div>
      <PrintHead title="Pencapaian Target Tenaga Penjualan" sub={`Periode ${tanggal(from)} s/d ${tanggal(to)}`} info={["Realisasi = DPP faktur penjualan yang sudah disubmit (tanpa saldo awal)"]} />
      <div className="no-print mb-3 flex flex-wrap items-end gap-2">
        <div className="w-40"><label className="mb-1 block text-xs text-zinc-500">Dari Tanggal</label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="w-40"><label className="mb-1 block text-xs text-zinc-500">Sampai Tanggal</label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {err && <div className="mb-3"><Alert>{err}</Alert></div>}
      <Card className="rp-card overflow-x-auto">
        <table className="w-full">
          <thead><tr>
            <Th>Kode</Th><Th>Tenaga Penjualan</Th><Th>Area</Th><Th className="text-right">Jml. Faktur</Th>
            <Th className="text-right">Target</Th><Th className="text-right">Realisasi (DPP)</Th><Th className="text-right">Capaian</Th>
            <Th className="text-right">Total Faktur</Th><Th className="text-right">Piutang</Th>
          </tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id || "none"} className="hover:bg-zinc-50">
                <Td>{l.code}</Td><Td>{l.name}</Td><Td>{l.area}</Td>
                <Td className="text-right tabular-nums">{number(l.n)}</Td>
                <Td className="text-right tabular-nums">{l.target ? rupiah(l.target) : "–"}</Td>
                <Td className="text-right tabular-nums">{rupiah(l.dpp)}</Td>
                <Td className={cn("text-right tabular-nums font-semibold", l.pct === null ? "text-zinc-400" : l.pct >= 100 ? "text-emerald-700" : l.pct >= 75 ? "text-amber-700" : "text-red-600")}>
                  {l.pct === null ? "–" : `${number(Math.round(l.pct * 10) / 10)}%`}
                </Td>
                <Td className="text-right tabular-nums">{rupiah(l.total)}</Td>
                <Td className="text-right tabular-nums">{rupiah(l.ar)}</Td>
              </tr>
            ))}
            {!loading && !lines.length && <tr><Td colSpan={9} className="py-10 text-center text-zinc-400">Belum ada data Tenaga Penjualan</Td></tr>}
          </tbody>
          {lines.length > 0 && (
            <tfoot><tr className="font-semibold">
              <Td className="bg-zinc-50" colSpan={3}>Total</Td>
              <Td className="bg-zinc-50 text-right tabular-nums">{number(sum((l) => l.n))}</Td>
              <Td className="bg-zinc-50 text-right tabular-nums">{rupiah(tT)}</Td>
              <Td className="bg-zinc-50 text-right tabular-nums">{rupiah(tD)}</Td>
              <Td className="bg-zinc-50 text-right tabular-nums">{tT > 0 ? `${number(Math.round((tD / tT) * 1000) / 10)}%` : "–"}</Td>
              <Td className="bg-zinc-50 text-right tabular-nums">{rupiah(sum((l) => l.total))}</Td>
              <Td className="bg-zinc-50 text-right tabular-nums">{rupiah(sum((l) => l.ar))}</Td>
            </tr></tfoot>
          )}
        </table>
      </Card>
      <PrintFoot opts={popts} />
    </div>
  );
}
