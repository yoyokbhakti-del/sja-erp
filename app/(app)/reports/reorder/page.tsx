"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";

export default function Reorder() {
  return (
    <Report title="Barang di Bawah Stok Minimum" source="v_reorder"
      filters={[{ key: "q", label: "Cari", type: "search", columns: ["item_code", "item_name"] }]}
      order={[{ column: "item_code", ascending: true }]}
      columns={[
        { key: "item_code", label: "Kode", href: (r) => docUrl("items", String(r.item_id)) }, { key: "item_name", label: "Nama Barang" },
        { key: "actual_qty", label: "Stok", type: "float" }, { key: "min_qty", label: "Minimum", type: "float" },
        { key: "short", label: "Kekurangan", type: "float", display: (r) => String(Math.max(0, Number(r.min_qty) - Number(r.actual_qty)).toLocaleString("id-ID")) },
        { key: "stock_uom", label: "Sat." },
      ]} />
  );
}
