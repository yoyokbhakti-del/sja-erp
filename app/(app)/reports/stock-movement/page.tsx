"use client";
import { Report } from "@/components/report";
import { byKey, docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function StockMovement() {
  return (
    <Report title="Mutasi Stok" source="v_stock_moves" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "warehouse_id", label: "Gudang", type: "link", target: "warehouses" },
        { key: "item_id", label: "Item", type: "link", target: "items" },
        { key: "item_type", label: "Jenis Item", type: "select", options: ["Bahan Baku", "Bahan Kemas", "Produk Jadi", "Barang Dagang", "Jasa", "Lainnya"] },
        { key: "q", label: "Cari", type: "search", columns: ["item_code", "item_name", "voucher_no", "batch_no"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "item_code", ascending: true }]}
      views={[
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["in_qty", "out_qty", "qty", "in_value", "out_value", "stock_value_difference"], sortBy: { key: "item_code" },
          columns: [
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "stock_uom", label: "Sat." },
            { key: "in_qty", label: "Masuk", type: "float" }, { key: "out_qty", label: "Keluar", type: "float" }, { key: "qty", label: "Selisih", type: "float" },
            { key: "in_value", label: "Nilai Masuk", type: "currency" }, { key: "out_value", label: "Nilai Keluar", type: "currency" },
          ] },
        { key: "wh", label: "Rekap per Gudang & Barang", group: ["warehouse_id", "item_id"], sum: ["in_qty", "out_qty", "qty", "stock_value_difference"], sortBy: { key: "warehouse_code" },
          columns: [
            { key: "warehouse_code", label: "Gudang" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "stock_uom", label: "Sat." },
            { key: "in_qty", label: "Masuk", type: "float" }, { key: "out_qty", label: "Keluar", type: "float" }, { key: "qty", label: "Selisih", type: "float" },
            { key: "stock_value_difference", label: "Selisih Nilai", type: "currency" },
          ] },
        { key: "detail", label: "Rincian Transaksi", sum: ["in_qty", "out_qty"],
          columns: [
            { key: "posting_date", label: "Tanggal", type: "date" }, { key: "voucher_no", label: "No. Dokumen", href: (r) => (byKey[String(r.voucher_type)] ? docUrl(String(r.voucher_type), String(r.voucher_id)) : null) },
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "warehouse_code", label: "Gudang" }, { key: "batch_no", label: "Batch" },
            { key: "in_qty", label: "Masuk", type: "float" }, { key: "out_qty", label: "Keluar", type: "float" }, { key: "stock_uom", label: "Sat." },
          ] },
      ]} />
  );
}
