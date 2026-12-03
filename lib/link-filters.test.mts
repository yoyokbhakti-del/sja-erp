// Jalankan: node --experimental-strip-types --test lib/link-filters.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLinkFilters, splitFilterKey } from "./link-filters.ts";

const byParty = (d: Record<string, unknown>) => ({ supplier_id: d.supplier_id, "outstanding_amount.gt": 0 });

test("filter tetap dikembalikan apa adanya", () => {
  assert.deepEqual(resolveLinkFilters({ docstatus: 1 }, {}), { docstatus: 1 });
});

test("filter fungsi memakai dokumen induk: hanya faktur supplier terpilih", () => {
  assert.deepEqual(resolveLinkFilters(byParty, { supplier_id: "S1" }), { supplier_id: "S1", "outstanding_amount.gt": 0 });
});

test("nilai kosong dibuang supaya belum pilih supplier tetap bisa melihat daftar", () => {
  assert.deepEqual(resolveLinkFilters(byParty, {}), { "outstanding_amount.gt": 0 });
});

test("tanpa filter -> undefined", () => {
  assert.equal(resolveLinkFilters(undefined, {}), undefined);
});

test("kunci dengan operator dipecah; tanpa operator = eq", () => {
  assert.deepEqual(splitFilterKey("outstanding_amount.gt"), ["outstanding_amount", "gt"]);
  assert.deepEqual(splitFilterKey("supplier_id"), ["supplier_id", "eq"]);
  assert.deepEqual(splitFilterKey("x.bogus"), ["x.bogus", "eq"]);
});
