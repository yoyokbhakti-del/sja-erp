"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function ProductionMaterials() {
  return (
    <Report title="Pemakaian Bahan Produksi" source="v_production_materials" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "item_id", label: "Bahan", type: "link", target: "items" },
        { key: "q", label: "Cari", type: "search", columns: ["work_order_no", "item_code", "item_name", "product_name", "batch_no"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "work_order_no", ascending: true }]}
      views={[
        { key: "item", label: "Rekap per Bahan", group: ["item_id"], sum: ["qty", "amount"], sortBy: { key: "item_code" },
          columns: [
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Bahan" }, { key: "item_type", label: "Jenis" },
            { key: "qty", label: "Total Dipakai", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "amount", label: "Nilai", type: "currency" },
          ] },
        { key: "detail", label: "Rincian per Produksi", sum: ["amount"],
          columns: [
            { key: "posting_date", label: "Tanggal", type: "date" }, { key: "work_order_no", label: "No. Produksi", href: (r) => docUrl("work_orders", String(r.work_order_id)) },
            { key: "product_name", label: "Produk" }, { key: "product_batch", label: "Batch Produk" },
            { key: "item_code", label: "Kode Bahan" }, { key: "item_name", label: "Nama Bahan" }, { key: "batch_no", label: "Batch Bahan" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "amount", label: "Nilai", type: "currency" },
          ] },
      ]} />
  );
}
