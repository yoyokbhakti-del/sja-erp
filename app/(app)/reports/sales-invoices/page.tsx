"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function SalesInvoices() {
  return (
    <Report title="Penjualan per Faktur" source="v_sales_invoices" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "customer_id", label: "Pelanggan", type: "link", target: "customers" },
        { key: "sales_person_id", label: "Tenaga Penjualan", type: "link", target: "sales_persons" },
        { key: "status", label: "Status", type: "select", options: ["Belum Dibayar", "Dibayar Sebagian", "Lunas"] },
        { key: "q", label: "Cari", type: "search", columns: ["name", "customer_name", "faktur_pajak_no"] },
      ]}
      extra={(q) => q.eq("is_opening", false)}
      order={[{ column: "posting_date", ascending: true }, { column: "name", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian Faktur", sum: ["net_total", "tax_amount", "grand_total", "paid_amount", "outstanding_amount"],
          columns: [
            { key: "posting_date", label: "Tanggal", type: "date" }, { key: "name", label: "No. Faktur", href: (r) => docUrl("sales_invoices", String(r.id)) },
            { key: "customer_name", label: "Pelanggan" }, { key: "sales_person_name", label: "Sales" }, { key: "faktur_pajak_no", label: "No. Faktur Pajak" },
            { key: "due_date", label: "Jatuh Tempo", type: "date" },
            { key: "net_total", label: "DPP", type: "currency" }, { key: "tax_amount", label: "PPN", type: "currency" },
            { key: "grand_total", label: "Total", type: "currency" }, { key: "paid_amount", label: "Dibayar", type: "currency" },
            { key: "outstanding_amount", label: "Sisa", type: "currency" }, { key: "status", label: "Status" },
          ] },
        { key: "sp", label: "Rekap per Tenaga Penjualan", group: ["sales_person_id"], count: "n", sum: ["net_total", "tax_amount", "grand_total", "paid_amount", "outstanding_amount"], sortBy: { key: "net_total", desc: true },
          columns: [
            { key: "sales_person_code", label: "Kode" }, { key: "sales_person_name", label: "Tenaga Penjualan" }, { key: "n", label: "Jml. Faktur", type: "int" },
            { key: "net_total", label: "DPP", type: "currency" }, { key: "tax_amount", label: "PPN", type: "currency" },
            { key: "grand_total", label: "Total", type: "currency" }, { key: "paid_amount", label: "Dibayar", type: "currency" },
            { key: "outstanding_amount", label: "Piutang", type: "currency" },
          ] },
        { key: "party", label: "Rekap per Pelanggan", group: ["customer_id"], count: "n", sum: ["net_total", "tax_amount", "grand_total", "paid_amount", "outstanding_amount"], sortBy: { key: "grand_total", desc: true },
          columns: [
            { key: "customer_code", label: "Kode" }, { key: "customer_name", label: "Pelanggan" }, { key: "n", label: "Jml. Faktur", type: "int" },
            { key: "net_total", label: "DPP", type: "currency" }, { key: "tax_amount", label: "PPN", type: "currency" },
            { key: "grand_total", label: "Total", type: "currency" }, { key: "paid_amount", label: "Dibayar", type: "currency" },
            { key: "outstanding_amount", label: "Sisa", type: "currency" },
          ] },
      ]} />
  );
}
