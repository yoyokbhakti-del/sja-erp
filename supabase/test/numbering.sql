-- Uji penomoran dokumen (0021). Jalankan di DB baru: stub -> migrasi -> seed -> file ini.
\set QUIET on
\set ON_ERROR_STOP on
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@sja.test');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b2', 'viewer@sja.test');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';

\echo '=== 1. Susunan nomor & kunci periode ==='
do $$
declare s public.numbering_settings;
begin
  s := row('sales_invoices','INV.',' ','YY','MM',4,'monthly',now(),null)::public.numbering_settings;
  assert public.format_doc_name(s, '2026-12-03', 1) = 'INV. 26120001', 'format INV';
  assert public.numbering_period_key(s, '2026-12-03') = '2612', 'periode bulanan';
  s.reset := 'yearly';  assert public.numbering_period_key(s, '2026-12-03') = '26',  'periode tahunan';
  s.reset := 'never';   assert public.numbering_period_key(s, '2026-12-03') = 'all', 'tanpa reset';
  s := row('purchase_orders','PO','-','YYYY','none',5,'yearly',now(),null)::public.numbering_settings;
  assert public.format_doc_name(s, '2026-12-03', 7) = 'PO-202600007', 'format YYYY tanpa bulan';
end $$;

\echo '=== 2. Nomor dokumen baru dari trigger ==='
create temp table t_old as select count(*) n from sales_orders where name like 'SO-2026-%';
do $$
declare c uuid := (select id from customers order by code limit 1);
        w uuid := (select id from warehouses order by code limit 1);
        n1 text; n2 text; n3 text; n4 text; n5 text;
begin
  insert into sales_orders (customer_id, set_warehouse_id, transaction_date) values (c, w, '2026-12-03') returning name into n1;
  insert into sales_orders (customer_id, set_warehouse_id, transaction_date) values (c, w, '2026-12-03') returning name into n2;
  assert n1 = 'SO. 26120001', 'SO pertama Desember: ' || n1;
  assert n2 = 'SO. 26120002', 'SO kedua Desember: ' || n2;

  insert into sales_orders (customer_id, set_warehouse_id, transaction_date) values (c, w, '2026-11-20') returning name into n3;
  assert n3 = 'SO. 26110001', 'SO bertanggal November: ' || n3;

  update numbering_settings set prefix = 'PJ.' where doctype = 'sales_orders';
  insert into sales_orders (customer_id, set_warehouse_id, transaction_date) values (c, w, '2026-12-05') returning name into n4;
  assert n4 = 'PJ. 26120003', 'awalan diganti, nomor berlanjut: ' || n4;

  update numbering_settings set prefix = 'SO.' where doctype = 'sales_orders';
  insert into sales_orders (name, customer_id, set_warehouse_id, transaction_date) values ('SO. 26120004', c, w, '2026-12-05');
  insert into sales_orders (customer_id, set_warehouse_id, transaction_date) values (c, w, '2026-12-06') returning name into n5;
  assert n5 = 'SO. 26120005', 'nomor terpakai dilewati: ' || n5;
end $$;
do $$ begin
  assert (select count(*) from sales_orders where name like 'SO-2026-%') = (select n from t_old), 'nomor lama tidak berubah';
end $$;

\echo '=== 3. Hak akses & validasi ==='
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$
declare k int;
begin
  update numbering_settings set prefix = 'XX.' where doctype = 'sales_invoices';
  get diagnostics k = row_count;
  assert k = 0, 'viewer tidak boleh mengubah pengaturan';
  assert (select count(*) from numbering_settings) = 14, 'viewer boleh membaca 14 baris';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ begin
  begin
    update numbering_settings set prefix = '' where doctype = 'sales_invoices';
    assert false, 'awalan kosong harus ditolak';
  exception when check_violation then null;
  end;
end $$;
do $$ begin
  assert exists (select 1 from public.numbering_counters() where doctype = 'sales_orders' and period = '2612' and current = 5), 'numbering_counters';
end $$;

select 'NUMBERING TESTS PASSED' as ok;
