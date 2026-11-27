"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function Receipts() {
  return (
    <Report title="Penerimaan Barang" source="v_receipt_lines" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "supplier_id", label: "Supplier", type: "link", target: "suppliers" },
        { key: "item_id", label: "Barang", type: "link", target: "items" },
        { key: "q", label: "Cari", type: "search", columns: ["receipt_no", "order_no", "item_name", "supplier_name", "batch_no", "supplier_delivery_note"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "receipt_no", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian", sum: ["amount"],
          columns: [{ key: "posting_date", label: "Tanggal", type: "date" }, { key: "receipt_no", label: "No. Penerimaan", href: (r) => docUrl("purchase_receipts", String(r.receipt_id)) },
            { key: "order_no", label: "No. PO" }, { key: "supplier_name", label: "Supplier" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "batch_no", label: "Batch" }, { key: "expiry_date", label: "Exp.", type: "date" }, { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "amount", label: "Nilai", type: "currency" },
          ] },
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["qty", "amount"], sortBy: { key: "item_code" },
          columns: [{ key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "item_type", label: "Jenis" }, { key: "qty", label: "Qty Diterima", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "amount", label: "Nilai", type: "currency" }] },
        { key: "supp", label: "Rekap per Supplier", group: ["supplier_id"], sum: ["amount"], count: "n", sortBy: { key: "amount", desc: true },
          columns: [{ key: "supplier_code", label: "Kode" }, { key: "supplier_name", label: "Supplier" }, { key: "n", label: "Jml. Baris", type: "int" }, { key: "amount", label: "Nilai", type: "currency" }] },
      ]} />
  );
}
