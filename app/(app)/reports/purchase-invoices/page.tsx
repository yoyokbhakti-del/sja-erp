"use client";
import { Report } from "@/components/report";
import { docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function PurchaseInvoices() {
  return (
    <Report title="Pembelian per Faktur" source="v_purchase_invoices" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "supplier_id", label: "Supplier", type: "link", target: "suppliers" },
        { key: "status", label: "Status", type: "select", options: ["Belum Dibayar", "Dibayar Sebagian", "Lunas"] },
        { key: "q", label: "Cari", type: "search", columns: ["name", "supplier_name", "bill_no"] },
      ]}
      extra={(q) => q.eq("is_opening", false)}
      order={[{ column: "posting_date", ascending: true }, { column: "name", ascending: true }]}
      views={[
        { key: "detail", label: "Rincian Faktur", sum: ["net_total", "tax_amount", "grand_total", "paid_amount", "outstanding_amount"],
          columns: [
            { key: "posting_date", label: "Tanggal", type: "date" }, { key: "name", label: "No. Faktur", href: (r) => docUrl("purchase_invoices", String(r.id)) },
            { key: "supplier_name", label: "Supplier" }, { key: "bill_no", label: "No. Tagihan Supplier" },
            { key: "due_date", label: "Jatuh Tempo", type: "date" },
            { key: "net_total", label: "DPP", type: "currency" }, { key: "tax_amount", label: "PPN", type: "currency" },
            { key: "grand_total", label: "Total", type: "currency" }, { key: "paid_amount", label: "Dibayar", type: "currency" },
            { key: "outstanding_amount", label: "Sisa", type: "currency" }, { key: "status", label: "Status" },
          ] },
        { key: "party", label: "Rekap per Supplier", group: ["supplier_id"], count: "n", sum: ["net_total", "tax_amount", "grand_total", "paid_amount", "outstanding_amount"], sortBy: { key: "grand_total", desc: true },
          columns: [
            { key: "supplier_code", label: "Kode" }, { key: "supplier_name", label: "Supplier" }, { key: "n", label: "Jml. Faktur", type: "int" },
            { key: "net_total", label: "DPP", type: "currency" }, { key: "tax_amount", label: "PPN", type: "currency" },
            { key: "grand_total", label: "Total", type: "currency" }, { key: "paid_amount", label: "Dibayar", type: "currency" },
            { key: "outstanding_amount", label: "Sisa", type: "currency" },
          ] },
      ]} />
  );
}
