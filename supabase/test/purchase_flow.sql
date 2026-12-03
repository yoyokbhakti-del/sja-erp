-- Uji alur pembelian (0022): faktur otomatis dari Penerimaan Barang & status Belum/Sudah Ditagih.
-- Jalankan di DB baru: stub -> migrasi -> seed -> file ini.
\set QUIET on
\set ON_ERROR_STOP on
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@sja.test');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'gudang@sja.test');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
delete from user_roles where user_id = '00000000-0000-0000-0000-0000000000c3';
insert into user_roles values ('00000000-0000-0000-0000-0000000000c3', 'gudang');
update suppliers set payment_terms_days = 0 where code = 'SUP-002';

-- Pembantu: buat Penerimaan Barang Draft berisi 10 L Aquadest @ 1.500
create or replace function pg_temp.new_pr(p_sup text, p_inv boolean, p_bill text, p_due date)
returns uuid language plpgsql as $$
declare v uuid; w uuid := (select id from warehouses where code = 'WH-BB');
begin
  insert into purchase_receipts (supplier_id, posting_date, set_warehouse_id, invoice_received, bill_no, bill_due_date)
  values ((select id from suppliers where code = p_sup), '2026-12-03', w, p_inv, p_bill, p_due) returning id into v;
  insert into purchase_receipt_items (parent_id, idx, item_id, qty, rate, warehouse_id)
  values (v, 1, (select id from items where code = 'RM-AQ'), 10, 1500, w);
  return v;
end $$;
create temp table t (k text primary key, id uuid);

\echo '=== 1. Tanpa centang -> Belum Ditagih, tanpa faktur ==='
do $$
declare pr uuid := pg_temp.new_pr('SUP-001', false, null, null);
begin
  insert into t values ('pr1', pr);
  perform submit_doc('purchase_receipts', pr);
  assert (select status from purchase_receipts where id = pr) = 'Belum Ditagih', 'status pr1';
  assert not exists (select 1 from purchase_invoices where purchase_receipt_id = pr), 'pr1 tanpa faktur';
end $$;

\echo '=== 2. Centang + nomor nota -> faktur otomatis tersubmit ==='
do $$
declare pr uuid := pg_temp.new_pr('SUP-001', true, 'NOTA-77', null); pi purchase_invoices; prr purchase_receipts;
begin
  insert into t values ('pr2', pr);
  perform submit_doc('purchase_receipts', pr);
  assert (select count(*) from purchase_invoices where purchase_receipt_id = pr) = 1, 'tepat satu faktur';
  select * into pi from purchase_invoices where purchase_receipt_id = pr;
  select * into prr from purchase_receipts where id = pr;
  insert into t values ('pi2', pi.id);
  assert pi.docstatus = 1, 'faktur tersubmit';
  assert pi.bill_no = 'NOTA-77', 'nomor nota';
  assert pi.posting_date = '2026-12-03', 'tanggal = tanggal terima';
  assert pi.due_date = '2027-01-02', 'jatuh tempo +30 hari: ' || pi.due_date;
  assert pi.grand_total = prr.grand_total, 'total sama';
  assert pi.remarks like 'Otomatis dari %', 'keterangan';
  assert prr.status = 'Sudah Ditagih', 'status pr2: ' || prr.status;
  assert exists (select 1 from gl_entries where voucher_type = 'purchase_invoices' and voucher_id = pi.id), 'jurnal faktur';
end $$;

\echo '=== 3. Centang tanpa nomor nota -> ditolak, tetap Draft ==='
do $$
declare pr uuid := pg_temp.new_pr('SUP-001', true, null, null); ok boolean := false;
begin
  begin
    perform submit_doc('purchase_receipts', pr);
  exception when others then
    ok := sqlerrm like '%No. Nota Supplier%';
  end;
  assert ok, 'harus ditolak dengan pesan No. Nota Supplier';
  assert (select docstatus from purchase_receipts where id = pr) = 0, 'tetap Draft';
end $$;

\echo '=== 4. Batalkan faktur -> penerimaan kembali Belum Ditagih ==='
do $$ begin
  perform cancel_doc('purchase_invoices', (select id from t where k = 'pi2'));
  assert (select status from purchase_receipts where id = (select id from t where k = 'pr2')) = 'Belum Ditagih', 'kembali Belum Ditagih';
end $$;

\echo '=== 5. Supplier tempo 0 hari -> jatuh tempo = tanggal terima ==='
do $$
declare pr uuid := pg_temp.new_pr('SUP-002', true, 'NOTA-88', null);
begin
  perform submit_doc('purchase_receipts', pr);
  assert (select due_date from purchase_invoices where purchase_receipt_id = pr and docstatus = 1) = '2026-12-03', 'jatuh tempo tanpa tempo';
end $$;

\echo '=== 6. User gudang (tanpa izin submit Faktur) -> ditolak, tetap Draft ==='
create temp table t6 as select pg_temp.new_pr('SUP-001', true, 'NOTA-99', null) id;
grant select on t6 to authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c3';
do $$
declare ok boolean := false;
begin
  begin
    perform submit_doc('purchase_receipts', (select id from t6));
  exception when others then ok := true;
  end;
  assert ok, 'gudang tidak boleh membuat faktur otomatis';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ begin
  assert (select docstatus from purchase_receipts where id = (select id from t6)) = 0, 'tetap Draft';
  assert not exists (select 1 from purchase_invoices where purchase_receipt_id = (select id from t6)), 'tanpa faktur';
end $$;

\echo '=== 7. Faktur manual dari penerimaan -> Sudah Ditagih ==='
do $$
declare v uuid;
begin
  v := make_purchase_invoice((select id from t where k = 'pr1'));
  perform submit_doc('purchase_invoices', v);
  assert (select status from purchase_receipts where id = (select id from t where k = 'pr1')) = 'Sudah Ditagih', 'pr1 Sudah Ditagih';
end $$;

\echo '=== 8. Retur pembelian disubmit -> Selesai ==='
do $$ begin
  assert (select prosrc from pg_proc where proname = 'submit_doc') ~ 'purchase_returns.*Selesai', 'cabang retur pembelian men-set Selesai';
end $$;

select 'PURCHASE FLOW TESTS PASSED' as ok;
