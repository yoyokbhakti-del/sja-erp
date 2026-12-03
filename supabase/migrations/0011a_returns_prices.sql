-- =====================================================================
-- 0011a RETUR PENJUALAN & PEMBELIAN + HARGA JUAL BERTINGKAT — diterapkan ke DB 5 Nov 2026
--   Disalin apa adanya dari supabase_migrations.schema_migrations
--   (versi 20261105130226, nama '0011a_returns_prices') pada 3 Des 2026.
-- =====================================================================
-- ----------------------------- AKUN ----------------------------------
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.accounts'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%account_type%';
  if c is not null then execute format('alter table public.accounts drop constraint %I', c); end if;
end $$;
alter table public.accounts add constraint accounts_account_type_check check (account_type in (
  'Kas','Bank','Piutang','Persediaan','PPN Masukan','Aset Tetap','Akumulasi Penyusutan',
  'Hutang','Barang Diterima Belum Ditagih','PPN Keluaran','Pajak',
  'Ekuitas','Ekuitas Saldo Awal','Pendapatan','Retur Penjualan','HPP','Penyesuaian Persediaan','Penyusutan','Beban'));

update public.accounts set account_type = 'Retur Penjualan' where code = '4102' and account_type is null;
update public.accounts set account_type = 'Penyusutan'      where code = '6107' and account_type is null;
insert into public.accounts (code, name, root_type, account_type, parent_id)
select '1504', 'Peralatan Kantor & Inventaris', 'Aset', 'Aset Tetap', (select id from public.accounts where code = '15')
 where not exists (select 1 from public.accounts where code = '1504');

create or replace function public._acc_or(p_type text, p_fallback text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.accounts
   where account_type = p_type and not is_group and not disabled
   order by is_default desc, code limit 1;
  return coalesce(v, public._acc(p_fallback));
end $$;

-- =====================================================================
-- 1. RETUR PENJUALAN & PEMBELIAN
-- =====================================================================
create table public.sales_returns (
  id               uuid primary key default gen_random_uuid(),
  name             text unique,
  customer_id      uuid not null references public.customers(id),
  posting_date     date not null default current_date,
  sales_invoice_id uuid not null references public.sales_invoices(id),
  update_stock     boolean not null default true,
  set_warehouse_id uuid references public.warehouses(id),
  reason           text,
  company_id       uuid not null default public.default_company() references public.companies(id),
  ppn_percent      numeric(5,2) not null default 11,
  total_qty        numeric(18,3) not null default 0,
  net_total        numeric(18,2) not null default 0,
  tax_amount       numeric(18,2) not null default 0,
  grand_total      numeric(18,2) not null default 0,
  applied_amount   numeric(18,2) not null default 0,
  remarks          text,
  docstatus        smallint not null default 0,
  status           text not null default 'Draft',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid
);
create table public.sales_return_items (
  id               uuid primary key default gen_random_uuid(),
  parent_id        uuid not null references public.sales_returns(id) on delete cascade,
  idx              integer not null default 1,
  item_id          uuid not null references public.items(id),
  qty              numeric(18,3) not null check (qty > 0),
  rate             numeric(18,2) not null default 0 check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  amount           numeric(18,2) generated always as (round(qty * rate * (1 - discount_percent / 100), 2)) stored,
  warehouse_id     uuid references public.warehouses(id),
  batch_no         text
);

create table public.purchase_returns (
  id                  uuid primary key default gen_random_uuid(),
  name                text unique,
  supplier_id         uuid not null references public.suppliers(id),
  posting_date        date not null default current_date,
  purchase_invoice_id uuid not null references public.purchase_invoices(id),
  update_stock        boolean not null default true,
  set_warehouse_id    uuid references public.warehouses(id),
  reason              text,
  company_id          uuid not null default public.default_company() references public.companies(id),
  ppn_percent         numeric(5,2) not null default 11,
  total_qty           numeric(18,3) not null default 0,
  net_total           numeric(18,2) not null default 0,
  tax_amount          numeric(18,2) not null default 0,
  grand_total         numeric(18,2) not null default 0,
  applied_amount      numeric(18,2) not null default 0,
  remarks             text,
  docstatus           smallint not null default 0,
  status              text not null default 'Draft',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid
);
create table public.purchase_return_items (
  id               uuid primary key default gen_random_uuid(),
  parent_id        uuid not null references public.purchase_returns(id) on delete cascade,
  idx              integer not null default 1,
  item_id          uuid not null references public.items(id),
  qty              numeric(18,3) not null check (qty > 0),
  rate             numeric(18,2) not null default 0 check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  amount           numeric(18,2) generated always as (round(qty * rate * (1 - discount_percent / 100), 2)) stored,
  warehouse_id     uuid references public.warehouses(id),
  batch_no         text,
  batch_allocation text
);

select public._setup_doc('sales_returns',    'SRET');
select public._setup_doc('purchase_returns', 'PRET');
select public._setup_child('sales_return_items',    'sales_returns');
select public._setup_child('purchase_return_items', 'purchase_returns');

create trigger sales_returns_totals    before insert or update on public.sales_returns    for each row execute function public.calc_parent_totals();
create trigger purchase_returns_totals before insert or update on public.purchase_returns for each row execute function public.calc_parent_totals();
create trigger sales_return_items_rollup    after insert or update or delete on public.sales_return_items    for each row execute function public.rollup_child('sales_returns');
create trigger purchase_return_items_rollup after insert or update or delete on public.purchase_return_items for each row execute function public.rollup_child('purchase_returns');

create or replace function public.make_sales_return(p_si uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.sales_invoices; v_id uuid; v_wh uuid;
begin
  perform public.require_perm('sales_returns', 'write');
  select * into s from public.sales_invoices where id = p_si;
  if s.docstatus is distinct from 1 then raise exception 'Sales Invoice harus sudah disubmit'; end if;
  if s.is_opening then raise exception 'Invoice saldo awal tidak bisa diretur. Gunakan Journal Entry untuk koreksi piutang lama.'; end if;
  select set_warehouse_id into v_wh from public.delivery_notes where id = s.delivery_note_id;
  insert into public.sales_returns (customer_id, sales_invoice_id, ppn_percent, company_id, set_warehouse_id, update_stock, remarks)
  values (s.customer_id, s.id, s.ppn_percent, s.company_id, v_wh, s.delivery_note_id is not null, 'Retur atas ' || s.name)
  returning id into v_id;

  if s.delivery_note_id is not null then
    insert into public.sales_return_items (parent_id, idx, item_id, qty, rate, discount_percent, warehouse_id, batch_no)
    select v_id, row_number() over (order by i.code, b.expiry_date nulls last), sl.item_id, -sum(sl.qty),
           (select rate from public.sales_invoice_items x where x.parent_id = p_si and x.item_id = sl.item_id order by idx limit 1),
           (select discount_percent from public.sales_invoice_items x where x.parent_id = p_si and x.item_id = sl.item_id order by idx limit 1),
           sl.warehouse_id, b.batch_no
      from public.stock_ledger sl
      join public.items i on i.id = sl.item_id
      left join public.batches b on b.id = sl.batch_id
     where sl.voucher_type = 'delivery_notes' and sl.voucher_id = s.delivery_note_id and not sl.is_cancelled
       and exists (select 1 from public.sales_invoice_items x where x.parent_id = p_si and x.item_id = sl.item_id)
     group by sl.item_id, i.code, sl.warehouse_id, b.batch_no, b.expiry_date
    having sum(sl.qty) < 0;
  end if;
  insert into public.sales_return_items (parent_id, idx, item_id, qty, rate, discount_percent)
  select v_id, 1000 + c.idx, c.item_id, c.qty, c.rate, c.discount_percent
    from public.sales_invoice_items c
   where c.parent_id = p_si
     and not exists (select 1 from public.sales_return_items r where r.parent_id = v_id and r.item_id = c.item_id);
  update public.sales_return_items r set idx = x.n
    from (select id, row_number() over (order by idx) n from public.sales_return_items where parent_id = v_id) x
   where r.id = x.id;
  return v_id;
end $$;

create or replace function public.make_purchase_return(p_pi uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.purchase_invoices; v_id uuid; v_wh uuid;
begin
  perform public.require_perm('purchase_returns', 'write');
  select * into s from public.purchase_invoices where id = p_pi;
  if s.docstatus is distinct from 1 then raise exception 'Purchase Invoice harus sudah disubmit'; end if;
  if s.is_opening then raise exception 'Invoice saldo awal tidak bisa diretur. Gunakan Journal Entry untuk koreksi hutang lama.'; end if;
  select set_warehouse_id into v_wh from public.purchase_receipts where id = s.purchase_receipt_id;
  insert into public.purchase_returns (supplier_id, purchase_invoice_id, ppn_percent, company_id, set_warehouse_id, update_stock, remarks)
  values (s.supplier_id, s.id, s.ppn_percent, s.company_id, v_wh, s.purchase_receipt_id is not null, 'Retur atas ' || s.name)
  returning id into v_id;

  if s.purchase_receipt_id is not null then
    insert into public.purchase_return_items (parent_id, idx, item_id, qty, rate, discount_percent, warehouse_id, batch_no)
    select v_id, row_number() over (order by i.code, b.expiry_date nulls last), sl.item_id, sum(sl.qty),
           (select rate from public.purchase_invoice_items x where x.parent_id = p_pi and x.item_id = sl.item_id order by idx limit 1),
           (select discount_percent from public.purchase_invoice_items x where x.parent_id = p_pi and x.item_id = sl.item_id order by idx limit 1),
           sl.warehouse_id, b.batch_no
      from public.stock_ledger sl
      join public.items i on i.id = sl.item_id
      left join public.batches b on b.id = sl.batch_id
     where sl.voucher_type = 'purchase_receipts' and sl.voucher_id = s.purchase_receipt_id and not sl.is_cancelled
       and exists (select 1 from public.purchase_invoice_items x where x.parent_id = p_pi and x.item_id = sl.item_id)
     group by sl.item_id, i.code, sl.warehouse_id, b.batch_no, b.expiry_date
    having sum(sl.qty) > 0;
  end if;
  insert into public.purchase_return_items (parent_id, idx, item_id, qty, rate, discount_percent)
  select v_id, 1000 + c.idx, c.item_id, c.qty, c.rate, c.discount_percent
    from public.purchase_invoice_items c
   where c.parent_id = p_pi
     and not exists (select 1 from public.purchase_return_items r where r.parent_id = v_id and r.item_id = c.item_id);
  update public.purchase_return_items r set idx = x.n
    from (select id, row_number() over (order by idx) n from public.purchase_return_items where parent_id = v_id) x
   where r.id = x.id;
  return v_id;
end $$;

create or replace function public._submit_sales_return(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  d public.sales_returns; s public.sales_invoices; r record; it public.items;
  v_inv numeric; v_prev numeric; v_wh uuid; v_batch uuid; v_rate numeric; v_applied numeric;
begin
  select * into d from public.sales_returns where id = p_id;
  select * into s from public.sales_invoices where id = d.sales_invoice_id for update;
  if s.docstatus is distinct from 1 then raise exception 'Invoice % belum disubmit / sudah dibatalkan', s.name; end if;
  if s.customer_id <> d.customer_id then raise exception 'Customer retur berbeda dengan customer di invoice %', s.name; end if;
  if s.is_opening then raise exception 'Invoice saldo awal tidak bisa diretur'; end if;
  if d.update_stock and s.delivery_note_id is null then
    raise exception 'Invoice % dibuat tanpa Surat Jalan, jadi stok tidak bisa dikembalikan. Hapus centang "Barang kembali ke gudang" (nota kredit saja).', s.name;
  end if;

  for r in select item_id, sum(qty) q from public.sales_return_items where parent_id = p_id group by item_id loop
    select coalesce(sum(qty), 0) into v_inv from public.sales_invoice_items where parent_id = s.id and item_id = r.item_id;
    select coalesce(sum(x.qty), 0) into v_prev from public.sales_return_items x join public.sales_returns h on h.id = x.parent_id
     where h.sales_invoice_id = s.id and h.docstatus = 1 and h.id <> p_id and x.item_id = r.item_id;
    if r.q + v_prev > v_inv then
      raise exception 'Qty retur % (%) melebihi qty di invoice % (% , sudah diretur %)',
        (select code from public.items where id = r.item_id), r.q, s.name, v_inv, v_prev;
    end if;
  end loop;

  if d.update_stock then
    for r in select * from public.sales_return_items where parent_id = p_id order by idx loop
      select * into it from public.items where id = r.item_id;
      continue when not it.is_stock_item;
      v_wh := coalesce(r.warehouse_id, d.set_warehouse_id);
      if v_wh is null then raise exception 'Baris %: Gudang penerimaan retur wajib diisi', r.idx; end if;
      v_batch := public._ensure_batch(r.item_id, r.batch_no, null, null);
      select case when sum(qty) <> 0 then sum(stock_value_difference) / sum(qty) end into v_rate
        from public.stock_ledger
       where voucher_type = 'delivery_notes' and voucher_id = s.delivery_note_id and item_id = r.item_id
         and not is_cancelled and (v_batch is null or batch_id = v_batch);
      if v_rate is null then
        select case when sum(qty) <> 0 then sum(stock_value_difference) / sum(qty) end into v_rate
          from public.stock_ledger
         where voucher_type = 'delivery_notes' and voucher_id = s.delivery_note_id and item_id = r.item_id and not is_cancelled;
      end if;
      perform public._post_sle(r.item_id, v_wh, v_batch, r.qty, v_rate, d.posting_date, 'sales_returns', d.id, d.name);
    end loop;
  end if;

  v_applied := least(d.grand_total, greatest(s.outstanding_amount, 0));
  update public.sales_invoices set outstanding_amount = outstanding_amount - v_applied where id = s.id;
  perform public._update_invoice_status('sales_invoices', s.id);
  update public.sales_returns set applied_amount = v_applied where id = p_id;
end $$;

create or replace function public._submit_purchase_return(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  d public.purchase_returns; s public.purchase_invoices; r record; a record; it public.items;
  v_inv numeric; v_prev numeric; v_wh uuid; v_alloc text; v_applied numeric;
begin
  select * into d from public.purchase_returns where id = p_id;
  select * into s from public.purchase_invoices where id = d.purchase_invoice_id for update;
  if s.docstatus is distinct from 1 then raise exception 'Invoice % belum disubmit / sudah dibatalkan', s.name; end if;
  if s.supplier_id <> d.supplier_id then raise exception 'Supplier retur berbeda dengan supplier di invoice %', s.name; end if;
  if s.is_opening then raise exception 'Invoice saldo awal tidak bisa diretur'; end if;
  if d.update_stock and s.purchase_receipt_id is null and exists (
       select 1 from public.purchase_return_items c join public.items i on i.id = c.item_id
        where c.parent_id = p_id and i.is_stock_item) then
    raise exception 'Invoice % tidak punya Purchase Receipt. Hapus centang "Barang dikeluarkan dari gudang" (nota debit saja).', s.name;
  end if;

  for r in select item_id, sum(qty) q from public.purchase_return_items where parent_id = p_id group by item_id loop
    select coalesce(sum(qty), 0) into v_inv from public.purchase_invoice_items where parent_id = s.id and item_id = r.item_id;
    select coalesce(sum(x.qty), 0) into v_prev from public.purchase_return_items x join public.purchase_returns h on h.id = x.parent_id
     where h.purchase_invoice_id = s.id and h.docstatus = 1 and h.id <> p_id and x.item_id = r.item_id;
    if r.q + v_prev > v_inv then
      raise exception 'Qty retur % (%) melebihi qty di invoice % (% , sudah diretur %)',
        (select code from public.items where id = r.item_id), r.q, s.name, v_inv, v_prev;
    end if;
  end loop;

  if d.update_stock then
    for r in select * from public.purchase_return_items where parent_id = p_id order by idx loop
      select * into it from public.items where id = r.item_id;
      continue when not it.is_stock_item;
      v_wh := coalesce(r.warehouse_id, d.set_warehouse_id);
      if v_wh is null then raise exception 'Baris %: Gudang asal barang retur wajib diisi', r.idx; end if;
      v_alloc := null;
      for a in select * from public._issue_stock(r.item_id, v_wh, r.qty, r.batch_no, d.posting_date,
                                                  'purchase_returns', d.id, d.name, true) loop
        if a.batch_id is not null then
          v_alloc := concat_ws(', ', v_alloc,
                     (select batch_no from public.batches where id = a.batch_id) || ' (' || trim_scale(a.qty) || ')');
        end if;
      end loop;
      update public.purchase_return_items set batch_allocation = v_alloc where id = r.id;
    end loop;
  end if;

  v_applied := least(d.grand_total, greatest(s.outstanding_amount, 0));
  update public.purchase_invoices set outstanding_amount = outstanding_amount - v_applied where id = s.id;
  perform public._update_invoice_status('purchase_invoices', s.id);
  update public.purchase_returns set applied_amount = v_applied where id = p_id;
end $$;

create or replace function public._cancel_return(p_doctype text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_amt numeric;
begin
  if p_doctype = 'sales_returns' then
    select sales_invoice_id, applied_amount into v_inv, v_amt from public.sales_returns where id = p_id;
    update public.sales_invoices set outstanding_amount = outstanding_amount + v_amt where id = v_inv;
    perform public._update_invoice_status('sales_invoices', v_inv);
  else
    select purchase_invoice_id, applied_amount into v_inv, v_amt from public.purchase_returns where id = p_id;
    update public.purchase_invoices set outstanding_amount = outstanding_amount + v_amt where id = v_inv;
    perform public._update_invoice_status('purchase_invoices', v_inv);
  end if;
end $$;

-- =====================================================================
-- 2. HARGA JUAL BERTINGKAT
-- =====================================================================
alter table public.customers add column price_level text
  check (price_level in ('Level 1','Level 2','Level 3','Level 4','Level 5'));

create table public.item_prices (
  id          uuid primary key default gen_random_uuid(),
  item_label  text,
  item_id     uuid not null references public.items(id),
  price_level text check (price_level in ('Level 1','Level 2','Level 3','Level 4','Level 5')),
  customer_id uuid references public.customers(id),
  min_qty     numeric(18,3) not null default 0 check (min_qty >= 0),
  rate        numeric(18,2) not null default 0 check (rate >= 0),
  valid_from  date,
  valid_to    date,
  disabled    boolean not null default false,
  remarks     text,
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  constraint price_level_or_customer check ((price_level is null) <> (customer_id is null)),
  constraint price_valid_range check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index on public.item_prices (item_id);
select public._setup_master('item_prices');

create or replace function public.set_item_price_label()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.item_label := (select code || ' ' || name from public.items where id = new.item_id)
                    || ' · ' || coalesce((select name from public.customers where id = new.customer_id), new.price_level, '')
                    || case when new.min_qty > 0 then ' · min ' || trim_scale(new.min_qty) else '' end;
  return new;
end $$;
create trigger item_prices_label before insert or update on public.item_prices
  for each row execute function public.set_item_price_label();

create or replace function public.get_selling_rate(p_item uuid, p_customer uuid, p_qty numeric default 1, p_date date default current_date)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare v_level text; v numeric;
begin
  if not public.has_perm('items', 'read') then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  select price_level into v_level from public.customers where id = p_customer;
  select rate into v from public.item_prices
   where item_id = p_item and not disabled
     and (customer_id = p_customer or (customer_id is null and price_level = v_level))
     and min_qty <= coalesce(p_qty, 0)
     and (valid_from is null or valid_from <= coalesce(p_date, current_date))
     and (valid_to   is null or valid_to   >= coalesce(p_date, current_date))
   order by (customer_id is not null) desc, min_qty desc, valid_from desc nulls last
   limit 1;
  if v is null then select standard_selling_rate into v from public.items where id = p_item; end if;
  return coalesce(v, 0);
end $$;

create or replace function public.apply_selling_prices(p_doc uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_tbl text; v_child text; v_cust uuid; v_date date; v_ds int; v_n int;
begin
  if exists (select 1 from public.sales_orders where id = p_doc) then
    v_tbl := 'sales_orders'; v_child := 'sales_order_items';
    select customer_id, transaction_date, docstatus into v_cust, v_date, v_ds from public.sales_orders where id = p_doc;
  elsif exists (select 1 from public.delivery_notes where id = p_doc) then
    v_tbl := 'delivery_notes'; v_child := 'delivery_note_items';
    select customer_id, posting_date, docstatus into v_cust, v_date, v_ds from public.delivery_notes where id = p_doc;
  elsif exists (select 1 from public.sales_invoices where id = p_doc) then
    v_tbl := 'sales_invoices'; v_child := 'sales_invoice_items';
    select customer_id, posting_date, docstatus into v_cust, v_date, v_ds from public.sales_invoices where id = p_doc;
  else
    raise exception 'Dokumen tidak ditemukan';
  end if;
  perform public.require_perm(v_tbl, 'write');
  if v_ds <> 0 then raise exception 'Hanya untuk dokumen Draft'; end if;
  execute format('update public.%I c set rate = public.get_selling_rate(c.item_id, $2, c.qty, $3) where c.parent_id = $1', v_child)
    using p_doc, v_cust, v_date;
  get diagnostics v_n = row_count;
  return v_n;
end $$;