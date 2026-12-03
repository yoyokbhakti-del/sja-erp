// Filter untuk pilihan link: bisa nilai tetap atau fungsi dari dokumen induk
// (mis. faktur hanya milik supplier yang sedang dipilih). Kunci boleh berakhiran
// operator: "kolom.gt", ".gte", ".lt", ".lte", ".neq"; tanpa akhiran = sama dengan.

export type Row = Record<string, unknown>;
export type LinkFilters = Row | ((parent: Row) => Row);

const OPS = ["gt", "gte", "lt", "lte", "neq"] as const;
export type FilterOp = (typeof OPS)[number] | "eq";

/** Hasil akhir filter untuk dokumen induk ini; nilai kosong (null/undefined/"") dibuang. */
export function resolveLinkFilters(f: LinkFilters | undefined, parent: Row): Row | undefined {
  if (!f) return undefined;
  const raw = typeof f === "function" ? f(parent) : f;
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined && v !== null && v !== ""));
}

/** "outstanding_amount.gt" -> ["outstanding_amount", "gt"]; "supplier_id" -> ["supplier_id", "eq"]. */
export function splitFilterKey(key: string): [string, FilterOp] {
  const i = key.lastIndexOf(".");
  const op = i > 0 ? key.slice(i + 1) : "";
  return (OPS as readonly string[]).includes(op) ? [key.slice(0, i), op as FilterOp] : [key, "eq"];
}
