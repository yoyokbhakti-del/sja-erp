"use client";
import { Report } from "@/components/report";
import { byKey, docUrl } from "@/lib/doctypes";
import { monthStart, periodFilters } from "@/lib/report-helpers";

export default function Journal() {
  return (
    <Report title="Jurnal Umum" source="v_general_ledger" landscape
      initial={{ posting_date_from: monthStart() }}
      filters={[
        ...periodFilters(),
        { key: "account_id", label: "Akun", type: "link", target: "accounts" },
        { key: "q", label: "Cari No. Dokumen / Keterangan", type: "search", columns: ["voucher_no", "party_name", "remarks"] },
      ]}
      extra={(q) => q.eq("is_cancelled", false)}
      order={[{ column: "posting_date", ascending: true }, { column: "voucher_no", ascending: true }, { column: "debit", ascending: false }]}
      views={[
        { key: "detail", label: "Rincian Jurnal", sum: ["debit", "credit"],
          columns: [{ key: "posting_date", label: "Tanggal", type: "date" }, { key: "voucher_no", label: "No. Bukti", href: (r) => (byKey[String(r.voucher_type)] ? docUrl(String(r.voucher_type), String(r.voucher_id)) : null) },
            { key: "account_code", label: "Kode Akun" }, { key: "account_name", label: "Nama Akun" }, { key: "party_name", label: "Customer / Supplier" },
            { key: "remarks", label: "Keterangan" }, { key: "debit", label: "Debit", type: "currency" }, { key: "credit", label: "Kredit", type: "currency" },
          ] },
        { key: "acc", label: "Rekap per Akun", group: ["account_id"], sum: ["debit", "credit"], sortBy: { key: "account_code" },
          columns: [{ key: "account_code", label: "Kode Akun" }, { key: "account_name", label: "Nama Akun" }, { key: "root_type", label: "Kelompok" },
            { key: "debit", label: "Debit", type: "currency" }, { key: "credit", label: "Kredit", type: "currency" }] },
      ]} />
  );
}
