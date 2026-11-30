"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { periodFilters } from "@/lib/report-helpers";

export default function SalesOrdersPending() {
  return (
    <Report title="Pesanan Penjualan Belum Terkirim" source="v_sales_order_lines" landscape
      initial={{ pending: true }}
      filters={[
        ...periodFilters("transaction_date"),
        { key: "customer_id", label: "Pelanggan", type: "link", target: "customers" },
        { key: "sales_person_id", label: "Tenaga Penjualan", type: "link", target: "sales_persons" },
        { key: "item_id", label: "Barang", type: "link", target: "items" },
        { key: "pending", label: "Hanya yang masih sisa", type: "check", apply: (q) => q.gt("pending_qty", 0) },
        { key: "q", label: "Cari", type: "search", columns: ["order_no", "item_code", "item_name", "customer_name"] },
      ]}
      order={[{ column: "transaction_date", ascending: true }, { column: "order_no", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian", sum: ["qty", "delivered_qty", "pending_qty", "pending_amount"],
          columns: [{ key: "transaction_date", label: "Tanggal", type: "date" }, { key: "order_no", label: "No. Pesanan", href: (r) => docUrl("sales_orders", String(r.order_id)) },
            { key: "delivery_date", label: "Tgl. Kirim", type: "date" }, { key: "customer_name", label: "Pelanggan" }, { key: "sales_person_name", label: "Sales" },
            { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Dipesan", type: "float" }, { key: "delivered_qty", label: "Terkirim", type: "float" }, { key: "pending_qty", label: "Sisa", type: "float" },
            { key: "stock_uom", label: "Sat." }, { key: "pending_amount", label: "Nilai Sisa", type: "currency" },
          ] },
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["qty", "delivered_qty", "pending_qty", "pending_amount"], sortBy: { key: "item_code" },
          columns: [{ key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Dipesan", type: "float" }, { key: "delivered_qty", label: "Terkirim", type: "float" }, { key: "pending_qty", label: "Sisa", type: "float" },
            { key: "stock_uom", label: "Sat." }, { key: "pending_amount", label: "Nilai Sisa", type: "currency" },
          ] },
      ]} />
  );
}
