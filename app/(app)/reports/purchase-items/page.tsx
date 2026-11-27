"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function PurchaseItems() {
  return (
    <Report title="Pembelian per Barang & Supplier" source="v_purchase_lines" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "supplier_id", label: "Supplier", type: "link", target: "suppliers" },
        { key: "item_id", label: "Barang", type: "link", target: "items" },
        { key: "q", label: "Cari", type: "search", columns: ["invoice_no", "item_code", "item_name", "supplier_name"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "invoice_no", ascending: true }]}
      views={[
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "amount", desc: true },
          columns: [{ key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "item_group", label: "Kelompok" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "party", label: "Rekap per Supplier", group: ["supplier_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], count: "n", sortBy: { key: "amount", desc: true },
          columns: [{ key: "supplier_code", label: "Kode" }, { key: "supplier_name", label: "Supplier" }, { key: "n", label: "Jml. Baris", type: "int" },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "party_item", label: "Rekap per Supplier & Barang", group: ["supplier_id", "item_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "supplier_name" },
          columns: [{ key: "supplier_name", label: "Supplier" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "detail", label: "Rincian", sum: ["qty", "gross_amount", "discount_amount", "amount"],
          columns: [{ key: "posting_date", label: "Tanggal", type: "date" }, { key: "invoice_no", label: "No. Faktur", href: (r) => docUrl("purchase_invoices", String(r.invoice_id)) },
            { key: "supplier_name", label: "Supplier" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "rate", label: "Harga", type: "currency" },
            { key: "discount_percent", label: "Disk %", type: "float" }, { key: "amount", label: "Jumlah", type: "currency" },
          ] },
      ]} />
  );
}
