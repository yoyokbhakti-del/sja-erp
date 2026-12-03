// Jalankan: node --experimental-strip-types --test lib/numbering.test.mts
// Kasus sama persis dengan supabase/test/numbering.sql supaya pratinjau = nomor dari database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDocName, periodKey, NUMBERING_DOCS, type NumberingCfg } from "./numbering.ts";

const inv: NumberingCfg = { doctype: "sales_invoices", prefix: "INV.", separator: " ", year_format: "YY", month_format: "MM", digits: 4, reset: "monthly" };
const dec3 = new Date(2026, 11, 3);

test("format INV. 26120001", () => {
  assert.equal(formatDocName(inv, dec3, 1), "INV. 26120001");
});

test("format YYYY tanpa bulan, pemisah strip", () => {
  const po: NumberingCfg = { doctype: "purchase_orders", prefix: "PO", separator: "-", year_format: "YYYY", month_format: "none", digits: 5, reset: "yearly" };
  assert.equal(formatDocName(po, dec3, 7), "PO-202600007");
});

test("kunci periode bulanan / tahunan / tanpa reset", () => {
  assert.equal(periodKey(inv, dec3), "2612");
  assert.equal(periodKey({ ...inv, reset: "yearly" }, dec3), "26");
  assert.equal(periodKey({ ...inv, reset: "never" }, dec3), "all");
});

test("nomor urut melebihi digit tidak dipotong", () => {
  assert.equal(formatDocName({ ...inv, digits: 3 }, dec3, 1234), "INV. 26121234");
});

test("daftar 14 jenis dokumen sesuai rancangan", () => {
  assert.deepEqual(NUMBERING_DOCS.map((d) => d.doctype), [
    "sales_orders", "delivery_notes", "sales_invoices", "sales_returns",
    "purchase_orders", "purchase_receipts", "purchase_invoices", "purchase_returns",
    "payment_entries", "journal_entries", "stock_entries", "stock_reconciliations",
    "boms", "work_orders",
  ]);
});
