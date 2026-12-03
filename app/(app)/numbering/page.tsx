"use client";
import { useEffect, useMemo, useState } from "react";
import { Save } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/format";
import { Alert, Button, Card, Input, PageHeader, Td, Th } from "@/components/ui";
import { usePerms } from "@/components/perms";
import { formatDocName, periodKey, NUMBERING_DOCS, type NumberingCfg } from "@/lib/numbering";

const MAX_LEN = 30;
const SEPARATORS: { v: string; label: string }[] = [
  { v: "", label: "Tanpa" }, { v: " ", label: "Spasi" }, { v: "-", label: "-" }, { v: "/", label: "/" }, { v: ".", label: "." },
];
const YEARS: { v: NumberingCfg["year_format"]; label: string }[] = [
  { v: "none", label: "Tidak ada" }, { v: "YY", label: "2 digit (26)" }, { v: "YYYY", label: "4 digit (2026)" },
];
const MONTHS: { v: NumberingCfg["month_format"]; label: string }[] = [
  { v: "none", label: "Tidak ada" }, { v: "MM", label: "2 digit (12)" },
];
const RESETS: { v: NumberingCfg["reset"]; label: string }[] = [
  { v: "never", label: "Tidak pernah" }, { v: "yearly", label: "Tiap tahun" }, { v: "monthly", label: "Tiap bulan" },
];
const DIGITS = [3, 4, 5, 6, 7, 8];

function Pick<T extends string | number>({ value, options, onChange, disabled, className = "w-28" }:
  { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean; className?: string }) {
  return (
    <select value={String(value)} disabled={disabled}
      onChange={(e) => onChange(options.find((o) => String(o.v) === e.target.value)!.v)}
      className={`h-8 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-sm outline-none focus:border-zinc-400 disabled:opacity-70 ${className}`}>
      {options.map((o) => <option key={String(o.v)} value={String(o.v)}>{o.label}</option>)}
    </select>
  );
}

export default function NumberingPage() {
  const sb = supabaseBrowser();
  const { can } = usePerms();
  const canEdit = can("numbering", "write");
  const [rows, setRows] = useState<Record<string, NumberingCfg>>({});
  const [saved, setSaved] = useState<Record<string, NumberingCfg>>({});
  const [counters, setCounters] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const today = useMemo(() => new Date(), []);

  async function load() {
    const [s, c] = await Promise.all([
      sb.from("numbering_settings").select("doctype,prefix,separator,year_format,month_format,digits,reset"),
      sb.rpc("numbering_counters"),
    ]);
    if (s.error || c.error) setMsg({ kind: "error", text: errMsg(s.error ?? c.error) });
    const byDoc = Object.fromEntries(((s.data ?? []) as NumberingCfg[]).map((r) => [r.doctype, r]));
    setRows(byDoc); setSaved(byDoc);
    setCounters(Object.fromEntries(((c.data ?? []) as { doctype: string; period: string; current: number }[])
      .map((r) => [`${r.doctype}|${r.period}`, r.current])));
    setLoaded(true);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const next = (cfg: NumberingCfg) => formatDocName(cfg, today, (counters[`${cfg.doctype}|${periodKey(cfg, today)}`] ?? 0) + 1);
  const problem = (cfg: NumberingCfg) =>
    !cfg.prefix.trim() ? "Awalan wajib diisi" : next(cfg).length > MAX_LEN ? `Nomor lebih dari ${MAX_LEN} karakter` : "";
  const changed = Object.values(rows).filter((r) => JSON.stringify(r) !== JSON.stringify(saved[r.doctype]));
  const invalid = Object.values(rows).filter((r) => problem(r));
  const upd = (doctype: string, patch: Partial<NumberingCfg>) => setRows((p) => ({ ...p, [doctype]: { ...p[doctype], ...patch } }));

  async function save() {
    if (invalid.length) return;
    setBusy(true);
    const { error } = await sb.from("numbering_settings").upsert(changed.map((r) => ({ ...r, prefix: r.prefix.trim() })));
    setBusy(false);
    if (error) return setMsg({ kind: "error", text: errMsg(error) });
    setMsg({ kind: "success", text: `Pengaturan penomoran tersimpan (${changed.length} dokumen). Dokumen baru berikutnya memakai format ini.` });
    load();
  }

  return (
    <div className="pb-10">
      <PageHeader title="Penomoran Dokumen" sub="Format nomor untuk dokumen baru. Nomor lama tidak berubah.">
        {canEdit && (
          <Button variant="primary" onClick={save} disabled={busy || !changed.length || invalid.length > 0}>
            <Save size={14} /> Simpan
          </Button>
        )}
      </PageHeader>
      {msg && <div className="mb-3"><Alert kind={msg.kind} onClose={() => setMsg(null)}>{msg.text}</Alert></div>}
      {!canEdit && <div className="mb-3"><Alert kind="info">Anda hanya bisa melihat. Mengubah penomoran butuh izin admin.</Alert></div>}
      {invalid.length > 0 && (
        <div className="mb-3"><Alert kind="error">
          {invalid.map((r) => `${NUMBERING_DOCS.find((d) => d.doctype === r.doctype)?.label}: ${problem(r)}`).join(" · ")}
        </Alert></div>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full">
          <thead><tr>
            <Th>Dokumen</Th><Th>Awalan</Th><Th>Pemisah</Th><Th>Tahun</Th><Th>Bulan</Th><Th>Digit</Th>
            <Th>Mulai 1 lagi</Th><Th>Nomor berikutnya</Th>
          </tr></thead>
          <tbody>
            {loaded && NUMBERING_DOCS.map(({ doctype, label }) => {
              const r = rows[doctype];
              if (!r) return null;
              const off = !canEdit;
              return (
                <tr key={doctype} className="hover:bg-zinc-50">
                  <Td className="whitespace-nowrap font-medium">{label}</Td>
                  <Td><Input value={r.prefix} maxLength={15} disabled={off} className="w-24"
                    onChange={(e) => upd(doctype, { prefix: e.target.value })} /></Td>
                  <Td><Pick value={r.separator} options={SEPARATORS} disabled={off} className="w-20" onChange={(v) => upd(doctype, { separator: v })} /></Td>
                  <Td><Pick value={r.year_format} options={YEARS} disabled={off} onChange={(v) => upd(doctype, { year_format: v })} /></Td>
                  <Td><Pick value={r.month_format} options={MONTHS} disabled={off} onChange={(v) => upd(doctype, { month_format: v })} /></Td>
                  <Td><Pick value={r.digits} options={DIGITS.map((d) => ({ v: d, label: String(d) }))} disabled={off} className="w-16"
                    onChange={(v) => upd(doctype, { digits: v })} /></Td>
                  <Td><Pick value={r.reset} options={RESETS} disabled={off} onChange={(v) => upd(doctype, { reset: v })} /></Td>
                  <Td className={`whitespace-nowrap font-mono ${problem(r) ? "text-red-600" : ""}`}>{next(r)}</Td>
                </tr>
              );
            })}
            {!loaded && <tr><Td colSpan={8} className="py-10 text-center text-zinc-400">Memuat…</Td></tr>}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-zinc-500">
        Nomor mengikuti tanggal dokumen. Nomor urut berlanjut walaupun awalan diganti di tengah periode, dan nomor yang sudah dipakai dilewati.
        &ldquo;Nomor berikutnya&rdquo; hanya perkiraan untuk tanggal hari ini.
      </p>
    </div>
  );
}
