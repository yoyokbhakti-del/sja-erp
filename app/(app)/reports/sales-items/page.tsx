"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function SalesItems() {
  return (
    <Report title="Penjualan per Barang, Pelanggan & Sales" source="v_sales_lines" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "customer_id", label: "Pelanggan", type: "link", target: "customers" },
        { key: "sales_person_id", label: "Tenaga Penjualan", type: "link", target: "sales_persons" },
        { key: "item_id", label: "Barang", type: "link", target: "items" },
        { key: "q", label: "Cari", type: "search", columns: ["invoice_no", "item_code", "item_name", "customer_name"] },
      ]}
      order={[{ column: "posting_date", ascending: true }, { column: "invoice_no", ascending: true }]}
      views={[
        { key: "item", label: "Rekap per Barang", group: ["item_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "amount", desc: true },
          columns: [{ key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" }, { key: "item_group", label: "Kelompok" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "party", label: "Rekap per Pelanggan", group: ["customer_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], count: "n", sortBy: { key: "amount", desc: true },
          columns: [{ key: "customer_code", label: "Kode" }, { key: "customer_name", label: "Pelanggan" }, { key: "n", label: "Jml. Baris", type: "int" },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "party_item", label: "Rekap per Pelanggan & Barang", group: ["customer_id", "item_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "customer_name" },
          columns: [{ key: "customer_name", label: "Pelanggan" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "sp", label: "Rekap per Tenaga Penjualan", group: ["sales_person_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "amount", desc: true },
          columns: [{ key: "sales_person_code", label: "Kode" }, { key: "sales_person_name", label: "Tenaga Penjualan" },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "sp_cust", label: "Rekap per Sales & Pelanggan", group: ["sales_person_id", "customer_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "sales_person_name" },
          columns: [{ key: "sales_person_name", label: "Tenaga Penjualan" }, { key: "customer_code", label: "Kode" }, { key: "customer_name", label: "Pelanggan" },
            { key: "gross_amount", label: "Bruto", type: "currency" }, { key: "discount_amount", label: "Diskon", type: "currency" }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "sp_item", label: "Rekap per Sales & Barang", group: ["sales_person_id", "item_id"], sum: ["qty", "gross_amount", "discount_amount", "amount"], sortBy: { key: "sales_person_name" },
          columns: [{ key: "sales_person_name", label: "Tenaga Penjualan" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "amount", label: "Netto", type: "currency" },
          ] },
        { key: "detail", label: "Rincian", sum: ["qty", "gross_amount", "discount_amount", "amount"],
          columns: [{ key: "posting_date", label: "Tanggal", type: "date" }, { key: "invoice_no", label: "No. Faktur", href: (r) => docUrl("sales_invoices", String(r.invoice_id)) },
            { key: "customer_name", label: "Pelanggan" }, { key: "sales_person_name", label: "Sales" }, { key: "item_code", label: "Kode" }, { key: "item_name", label: "Nama Barang" },
            { key: "qty", label: "Qty", type: "float" }, { key: "stock_uom", label: "Sat." }, { key: "rate", label: "Harga", type: "currency" },
            { key: "discount_percent", label: "Disk %", type: "float" }, { key: "amount", label: "Jumlah", type: "currency" },
          ] },
      ]} />
  );
}
