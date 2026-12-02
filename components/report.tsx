"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errMsg, number, rupiah, tanggal, waktu } from "@/lib/format";
import { Alert, Button, Card, Input, PageHeader, Td, Th } from "@/components/ui";
import { LinkField } from "@/components/link-field";
import { PrintControls, PrintFoot, PrintHead, PrintStyle, usePrintOpts } from "@/components/report-print";

type Row = Record<string, unknown>;
export type Col = {
  key: string; label: string; type?: "text" | "float" | "currency" | "date" | "datetime" | "int";
  href?: (r: Row) => string | null; display?: (r: Row) => string; tone?: (r: Row) => string;
  nowrap?: boolean;          // jangan dipecah ke baris baru saat dicetak
};
export type Filter =
  | { key: string; label: string; type: "link"; target: string }
  | { key: string; label: string; type: "date"; op: "gte" | "lte" }
  | { key: string; label: string; type: "search"; columns: string[] }
  | { key: string; label: string; type: "select"; options: string[] }
  | { key: string; label: string; type: "check"; apply: (q: any) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Tampilan laporan: rincian atau rekap (dikelompokkan per kolom tertentu). */
export type View = {
  key: string; label: string;
  group?: string[];          // kolom pengelompokan (kosong = rincian)
  columns: Col[];
  sum?: string[];            // kolom yang dijumlah (rekap & baris total)
  count?: string;            // nama kolom hitungan jumlah transaksi, mis. "n"
  sortBy?: { key: string; desc?: boolean };
};

const num = (c: Col) => ["float", "currency", "int"].includes(c.type ?? "");
const fmt = (c: Col, v: unknown) =>
  c.type === "currency" ? rupiah(v) : c.type === "float" ? number(v) : c.type === "int" ? number(v)
  : c.type === "date" ? tanggal(v) : c.type === "datetime" ? waktu(v) : v === null || v === undefined ? "" : String(v);

function aggregate(rows: Row[], v: View): Row[] {
  if (!v.group?.length) return rows;
  const m = new Map<string, Row>();
  for (const r of rows) {
    const k = v.group.map((g) => String(r[g] ?? "")).join("\u0001");
    let a = m.get(k);
    if (!a) { a = { ...r }; for (const s of v.sum ?? []) a[s] = 0; if (v.count) a[v.count] = 0; m.set(k, a); }
    for (const s of v.sum ?? []) a[s] = Number(a[s] ?? 0) + Number(r[s] ?? 0);
    if (v.count) a[v.count] = Number(a[v.count]) + 1;
  }
  const out = [...m.values()];
  if (v.sortBy) {
    const { key, desc } = v.sortBy;
    out.sort((a, b) => {
      const x = a[key], y = b[key];
      const c = typeof x === "number" || typeof y === "number" ? Number(x ?? 0) - Number(y ?? 0) : String(x ?? "").localeCompare(String(y ?? ""));
      return desc ? -c : c;
    });
  }
  return out;
}

/** Ringkasan kecil di atas tabel: jumlah & total per nilai kolom (mis. per kelompok umur). */
export type Summary = { title: string; by: string; value: string; order?: string[]; byLabel?: string };

export function Report({ title, source, columns, filters = [], order, initial = {}, extra, totals = [], views, landscape, summary }: {
  title: string; source: string; columns?: Col[]; filters?: Filter[]; summary?: Summary;
  order?: { column: string; ascending: boolean }[]; initial?: Record<string, unknown>;
  extra?: (q: any) => any; totals?: string[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  views?: View[]; landscape?: boolean;
}) {
  const allViews: View[] = views ?? [{ key: "detail", label: "Rincian", columns: columns ?? [], sum: totals }];
  const [f, setF] = useState<Record<string, unknown>>(initial);
  const [viewKey, setViewKey] = useState(allViews[0].key);
  const [raw, setRaw] = useState<Row[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [capped, setCapped] = useState(false);
  const [popts, setPopts] = usePrintOpts(landscape ? "landscape" : "portrait");

  const view = allViews.find((v) => v.key === viewKey) ?? allViews[0];
  const cols = view.columns;
  const rows = useMemo(() => aggregate(raw, view), [raw, view]);
  const sums = view.sum ?? [];
  const summaryRows = useMemo(() => {
    if (!summary) return [];
    const m = new Map<string, { n: number; v: number }>();
    for (const k of summary.order ?? []) m.set(k, { n: 0, v: 0 });
    for (const r of raw) {
      const k = String(r[summary.by] ?? "");
      const a = m.get(k) ?? { n: 0, v: 0 };
      a.n += 1; a.v += Number(r[summary.value] ?? 0); m.set(k, a);
    }
    return [...m.entries()].map(([k, a]) => ({ k, ...a }));
  }, [raw, summary]);
  const summaryTotal = summaryRows.reduce((s, x) => s + x.v, 0);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      const sb = supabaseBrowser();
      const build = () => {
        let q = sb.from(source).select("*");
        for (const fl of filters) {
          const v = f[fl.key];
          if (v === null || v === undefined || v === "" || v === false) continue;
          if (fl.type === "link") q = q.eq(fl.key, v);
          if (fl.type === "select") q = q.eq(fl.key, v);
          if (fl.type === "check") q = fl.apply(q);
          if (fl.type === "date") q = fl.op === "gte" ? q.gte(fl.key.replace(/_(from|to)$/, ""), v) : q.lte(fl.key.replace(/_(from|to)$/, ""), v);
          if (fl.type === "search") q = q.or(fl.columns.map((c) => `${c}.ilike.%${String(v).replace(/[,()]/g, " ")}%`).join(","));
        }
        if (extra) q = extra(q);
        for (const o of order ?? []) q = q.order(o.column, { ascending: o.ascending });
        return q;
      };
      // ambil bertahap per 1000 baris (batas server), maksimal 10.000
      const all: Row[] = [];
      let error: unknown = null;
      for (let from = 0; from < 10000; from += 1000) {
        const r = await build().range(from, from + 999);
        if (r.error) { error = r.error; break; }
        all.push(...((r.data as Row[]) ?? []));
        if (!r.data || r.data.length < 1000) break;
      }
      setErr(error ? errMsg(error) : "");
      setCapped(all.length >= 10000);
      setRaw(all);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [JSON.stringify(f)]); // eslint-disable-line react-hooks/exhaustive-deps

  function csv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const text = [cols.map((c) => esc(c.label)).join(","), ...rows.map((r) => cols.map((c) => esc(c.display ? c.display(r) : r[c.key])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" }));
    a.download = `${title}${view.group?.length ? ` - ${view.label}` : ""}.csv`;
    a.click();
  }

  // ringkasan filter untuk kop cetak
  const from = filters.find((x) => x.type === "date" && x.op === "gte");
  const to = filters.find((x) => x.type === "date" && x.op === "lte");
  const period = from || to
    ? `Periode ${f[from?.key ?? ""] ? tanggal(f[from!.key]) : "awal"} s/d ${f[to?.key ?? ""] ? tanggal(f[to!.key]) : tanggal(new Date().toISOString())}`
    : `Per ${tanggal(new Date().toISOString())}`;
  const info = filters.flatMap((fl) => {
    const v = f[fl.key];
    if (v === null || v === undefined || v === "" || v === false || fl.type === "date") return [];
    if (fl.type === "link") return [`${fl.label}: ${String(f[`${fl.key}__label`] || "")}`];
    if (fl.type === "check") return [fl.label];
    return [`${fl.label}: ${String(v)}`];
  });
  if (allViews.length > 1) info.unshift(`Tampilan: ${view.label}`);

  return (
    <div className="rp-doc pb-10">
      <PrintStyle opts={popts} />
      <div className="no-print">
        <PageHeader title={title} sub={loading ? "Memuat…" : `${rows.length} baris${capped ? " (dibatasi 10.000 transaksi – persempit filter)" : ""}`}>
          <Button variant="outline" onClick={csv}><Download size={14} /> Export CSV</Button>
          <PrintControls opts={popts} set={setPopts} />
        </PageHeader>
      </div>
      <PrintHead title={title} sub={period} info={info} />
      {(filters.length > 0 || allViews.length > 1) && (
        <div className="no-print mb-3 flex flex-wrap items-end gap-2">
          {allViews.length > 1 && (
            <div className="w-48">
              <label className="mb-1 block text-xs text-zinc-500">Tampilan</label>
              <select value={view.key} onChange={(e) => setViewKey(e.target.value)}
                className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-sm outline-none focus:border-zinc-400">
                {allViews.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
            </div>
          )}
          {filters.map((fl) => (
            fl.type === "check" ? (
              <label key={fl.key} className="flex h-8 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={!!f[fl.key]} onChange={(e) => setF({ ...f, [fl.key]: e.target.checked })} /> {fl.label}
              </label>
            ) : (
              <div key={fl.key} className={fl.type === "date" ? "w-40" : "w-56"}>
                <label className="mb-1 block text-xs text-zinc-500">{fl.label}</label>
                {fl.type === "link" ? (
                  <LinkField target={fl.target} value={f[fl.key]} label={String(f[`${fl.key}__label`] ?? "")}
                    onChange={(v, r) => setF({ ...f, [fl.key]: v, [`${fl.key}__label`]: r ? `${r.code ? `${r.code} – ` : ""}${r.name ?? ""}` : "" })} />
                ) : fl.type === "select" ? (
                  <select value={String(f[fl.key] ?? "")} onChange={(e) => setF({ ...f, [fl.key]: e.target.value })}
                    className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-sm outline-none focus:border-zinc-400">
                    <option value="">Semua</option>
                    {fl.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <Input type={fl.type === "date" ? "date" : "text"} value={String(f[fl.key] ?? "")}
                         onChange={(e) => setF({ ...f, [fl.key]: e.target.value })} />
                )}
              </div>
            )
          ))}
        </div>
      )}
      {err && <div className="mb-3"><Alert>{err}</Alert></div>}
      {summary && summaryRows.length > 0 && (
        <Card className="rp-card mb-3 w-full max-w-xl overflow-x-auto">
          <table className="rp-summary w-full">
            <thead><tr>
              <Th>{summary.byLabel ?? summary.title}</Th><Th className="text-right">Jumlah</Th>
              <Th className="text-right">Total</Th><Th className="text-right">%</Th>
            </tr></thead>
            <tbody>
              {summaryRows.map((x) => (
                <tr key={x.k}>
                  <Td className="rp-nw">{x.k}</Td>
                  <Td className="rp-nw text-right tabular-nums">{number(x.n)}</Td>
                  <Td className="rp-nw text-right tabular-nums">{rupiah(x.v)}</Td>
                  <Td className="rp-nw text-right tabular-nums">{summaryTotal ? `${number(Math.round((x.v / summaryTotal) * 1000) / 10)}%` : ""}</Td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold">
              <Td className="bg-zinc-50">Total</Td>
              <Td className="rp-nw bg-zinc-50 text-right tabular-nums">{number(summaryRows.reduce((s, x) => s + x.n, 0))}</Td>
              <Td className="rp-nw bg-zinc-50 text-right tabular-nums">{rupiah(summaryTotal)}</Td>
              <Td className="rp-nw bg-zinc-50 text-right tabular-nums">{summaryTotal ? "100%" : ""}</Td>
            </tr></tfoot>
          </table>
        </Card>
      )}
      <Card className="rp-card overflow-x-auto">
        <table className="w-full">
          <thead><tr>{cols.map((c) => <Th key={c.key} className={num(c) ? "text-right" : ""}>{c.label}</Th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={cn("hover:bg-zinc-50", r.is_cancelled ? "text-zinc-400 line-through" : "")}>
                {cols.map((c) => {
                  const href = c.href?.(r);
                  const v = c.display ? c.display(r) : fmt(c, r[c.key]);
                  return (
                    <Td key={c.key} className={cn(num(c) && "text-right tabular-nums", (num(c) || c.type === "date" || c.type === "datetime" || c.href || c.nowrap) && "rp-nw", c.tone?.(r))}>
                      {href ? <Link href={href} className="hover:underline">{v}</Link> : v}
                    </Td>
                  );
                })}
              </tr>
            ))}
            {!loading && !rows.length && <tr><Td colSpan={cols.length} className="py-10 text-center text-zinc-400">Tidak ada data</Td></tr>}
          </tbody>
          {sums.length > 0 && rows.length > 0 && (
            <tfoot><tr className="font-semibold">
              {cols.map((c, i) => (
                <Td key={c.key} className={cn("bg-zinc-50 rp-nw", num(c) && "text-right tabular-nums")}>
                  {sums.includes(c.key) || c.key === view.count ? fmt(c, rows.reduce((s, r) => s + Number(r[c.key] ?? 0), 0)) : i === 0 ? "Total" : ""}
                </Td>
              ))}
            </tr></tfoot>
          )}
        </table>
      </Card>
      <PrintFoot opts={popts} />
    </div>
  );
}
