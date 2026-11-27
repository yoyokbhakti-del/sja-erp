"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { periodFilters } from "@/lib/report-helpers";

export default function PurchaseOrdersPending() {
  return (
    <Report title="Pesanan Pembelian Belum Diterima" source="v_purchase_order_lines" landscape
      initial={{ pending: true }}
      filters={[
        ...periodFilters("transaction_date"),
        { key: "supplier_id", label: "Supplier", type: "link", target: "suppliers" },
        { key: "item_id", label: "Barang", type: "link", target: "items" },
        { key: "pending", label: "Hanya yang masih sisa", type: "check", apply: (q) => q.gt("pending_qty", 0) },
        { key: "q", label: "Cari", type: "search", columns: ["order_no", "item_code", "item_name", "supplier_name"] },
      ]}
      order={[{ column: "transaction_date", ascending: true }, { column: "order_no", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian", sum: ["qty", "received_qty", "pending_qty", "pending_amount"],
          columns: [{ key: "transaction_date", label: "Tanggal", type: "date" }, { key: "order_no", label: "No. Pesanan", href: (r) => docUrl("purchase_orders", String(r.order_id)) },
            { key: "schedule_date", label: "Tgl. Butuh", type: "date" }, { key: "supplier_name", label: "Supplier" },
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Dipesan", type: "float" }, { key: "received_qty", label: "Diterima", type: "float" }, { key: "pending_qty", label: "Sisa", type: "float" },
            { key: "stock_uom", label: "Sat." }, { key: "pending_amount", label: "Nilai Sisa", type: "currency" },
          ] },
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["qty", "received_qty", "pending_qty", "pending_amount"], sortBy: { key: "item_code" },
          columns: [{ key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Dipesan", type: "float" }, { key: "received_qty", label: "Diterima", type: "float" }, { key: "pending_qty", label: "Sisa", type: "float" },
            { key: "stock_uom", label: "Sat." }, { key: "pending_amount", label: "Nilai Sisa", type: "currency" },
          ] },
      ]} />
  );
}
