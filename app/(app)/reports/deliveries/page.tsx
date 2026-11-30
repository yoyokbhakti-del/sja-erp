"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function Deliveries() {
  return (
    <Report title="Pengiriman Barang (Surat Jalan)" source="v_delivery_lines" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "customer_id", label: "Pelanggan", type: "link", target: "customers" },
        { key: "sales_person_id", label: "Tenaga Penjualan", type: "link", target: "sales_persons" },
        { key: "item_id", label: "Barang", type: "link", target: "items" },
        { key: "q", label: "Cari", type: "search", columns: ["delivery_no", "order_no", "item_name", "customer_name", "batch_no", "vehicle_no"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "delivery_no", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian", sum: ["qty"],
          columns: [{ key: "posting_date", label: "Tanggal", type: "date" }, { key: "delivery_no", label: "No. SJ", href: (r) => docUrl("delivery_notes", String(r.delivery_id)) },
            { key: "order_no", label: "No. SO" }, { key: "customer_name", label: "Pelanggan" }, { key: "sales_person_name", label: "Sales" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "batch_no", label: "Batch" }, { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "vehicle_no", label: "Kendaraan" }, { key: "driver_name", label: "Sopir" },
          ] },
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["qty"], sortBy: { key: "item_code" },
          columns: [{ key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "qty", label: "Qty Dikirim", type: "float" }, { key: "stock_uom", label: "Sat." }] },
        { key: "cust", label: "Rekap per Pelanggan & Barang", group: ["customer_id", "item_id"], sum: ["qty"], sortBy: { key: "customer_name" },
          columns: [{ key: "customer_name", label: "Pelanggan" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "qty", label: "Qty Dikirim", type: "float" }, { key: "stock_uom", label: "Sat." }] },
      ]} />
  );
}
