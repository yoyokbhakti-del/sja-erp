"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function Production() {
  return (
    <Report title="Laporan Produksi" source="v_work_orders" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "item_id", label: "Produk", type: "link", target: "items" },
        { key: "q", label: "Cari", type: "search", columns: ["name", "item_code", "item_name", "batch_no", "bom_name"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "name", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian Perintah Produksi", sum: ["qty", "total_cost"],
          columns: [
            { key: "posting_date", label: "Tanggal", type: "date" }, { key: "name", label: "No. Produksi", href: (r) => docUrl("work_orders", String(r.id)) },
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Produk" }, { key: "batch_no", label: "No. Batch" },
            { key: "expiry_date", label: "Exp.", type: "date" }, { key: "qty", label: "Hasil", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "unit_cost", label: "HPP / Unit", type: "currency" }, { key: "total_cost", label: "Total Biaya", type: "currency" },
          ] },
        { key: "item", label: "Rekap per Produk", group: ["item_id"], sum: ["qty", "total_cost"], count: "n", sortBy: { key: "item_code" },
          columns: [
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Produk" }, { key: "n", label: "Jml. Batch", type: "int" },
            { key: "qty", label: "Total Hasil", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "total_cost", label: "Total Biaya", type: "currency" },
          ] },
      ]} />
  );
}
