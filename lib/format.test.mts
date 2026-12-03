// Jalankan: node --experimental-strip-types --test lib/format.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import { statusColor } from "./format.ts";

test("Belum Ditagih berwarna seperti Belum Dibayar (oranye)", () => {
  assert.equal(statusColor("Belum Ditagih", 1), statusColor("Belum Dibayar", 1));
});

test("Sudah Ditagih berwarna seperti Lunas (hijau)", () => {
  assert.equal(statusColor("Sudah Ditagih", 1), statusColor("Lunas", 1));
});
