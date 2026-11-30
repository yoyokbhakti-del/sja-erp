-- =====================================================================
-- 0017 TENAGA PENJUALAN (salesman)
--   Master sales_persons; kolom sales_person_id di Pelanggan (salesman
--   bawaan), Sales Order, Surat Jalan, Faktur & Retur Penjualan.
--   Bila kosong saat dibuat, terisi otomatis dari dokumen sumber
--   (SO -> SJ -> Faktur -> Retur) atau dari salesman bawaan pelanggan.
-- =====================================================================
create table if not exists public.sales_persons (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  phone      text,
  email      text,
  area       text,
  monthly_target numeric(18,2) not null default 0,
  disabled   boolean not null default false,
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid
);
select public._setup_master('sales_persons');

alter table public.customers      add column if not exists sales_person_id uuid references public.sales_persons(id);
alter table public.sales_orders   add column if not exists sales_person_id uuid references public.sales_persons(id);
alter table public.delivery_notes add column if not exists sales_person_id uuid references public.sales_persons(id);
alter table public.sales_invoices add column if not exists sales_person_id uuid references public.sales_persons(id);
alter table public.sales_returns  add column if not exists sales_person_id uuid references public.sales_persons(id);
create index if not exists sales_orders_sp_idx   on public.sales_orders (sales_person_id);
create index if not exists delivery_notes_sp_idx on public.delivery_notes (sales_person_id);
create index if not exists sales_invoices_sp_idx on public.sales_invoices (sales_person_id);

create or replace function public._default_sales_person()
returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new);
begin
  if new.sales_person_id is null then
    if tg_table_name = 'delivery_notes' and j->>'sales_order_id' is not null then
      select sales_person_id into new.sales_person_id from public.sales_orders where id = (j->>'sales_order_id')::uuid;
    elsif tg_table_name = 'sales_invoices' and j->>'delivery_note_id' is not null then
      select sales_person_id into new.sales_person_id from public.delivery_notes where id = (j->>'delivery_note_id')::uuid;
    elsif tg_table_name = 'sales_returns' and j->>'sales_invoice_id' is not null then
      select sales_person_id into new.sales_person_id from public.sales_invoices where id = (j->>'sales_invoice_id')::uuid;
    end if;
  end if;
  if new.sales_person_id is null and new.customer_id is not null then
    select sales_person_id into new.sales_person_id from public.customers where id = new.customer_id;
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['sales_orders','delivery_notes','sales_invoices','sales_returns'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_sales_person', t);
    execute format('create trigger %I before insert on public.%I for each row execute function public._default_sales_person()', t || '_sales_person', t);
  end loop;
end $$;

insert into public.permissions (role_id, doctype, can_read, can_write, can_submit, can_cancel) values
  ('penjualan', 'sales_persons', true, true, false, false),
  ('keuangan',  'sales_persons', true, false, false, false),
  ('gudang',    'sales_persons', true, false, false, false),
  ('viewer',    'sales_persons', true, false, false, false)
on conflict (role_id, doctype) do nothing;

-- view laporan: tambahkan salesman (kolom baru di akhir)
create or replace view public.v_sales_invoices with (security_invoker = true) as
select si.id, si.name, si.posting_date, si.due_date, si.faktur_pajak_no, si.status, si.is_opening,
       si.customer_id, c.code customer_code, c.name customer_name, c.customer_group,
       si.total_qty, si.net_total, si.tax_amount, si.grand_total, si.outstanding_amount,
       si.grand_total - si.outstanding_amount paid_amount, si.remarks,
       si.sales_person_id, sp.code sales_person_code, coalesce(sp.name, '(Tanpa salesman)') sales_person_name
  from public.sales_invoices si join public.customers c on c.id = si.customer_id
  left join public.sales_persons sp on sp.id = si.sales_person_id
 where si.docstatus = 1;

create or replace view public.v_sales_lines with (security_invoker = true) as
select l.id, si.id invoice_id, si.name invoice_no, si.posting_date,
       si.customer_id, c.code customer_code, c.name customer_name, c.customer_group,
       l.item_id, i.code item_code, i.name item_name, i.brand, g.name item_group, i.stock_uom,
       l.qty, l.rate, l.discount_percent, l.qty * l.rate gross_amount,
       l.qty * l.rate - l.amount discount_amount, l.amount,
       si.sales_person_id, sp.code sales_person_code, coalesce(sp.name, '(Tanpa salesman)') sales_person_name
  from public.sales_invoice_items l
  join public.sales_invoices si on si.id = l.parent_id and si.docstatus = 1 and not coalesce(si.is_opening, false)
  join public.customers c on c.id = si.customer_id
  join public.items i on i.id = l.item_id
  left join public.item_groups g on g.id = i.item_group_id
  left join public.sales_persons sp on sp.id = si.sales_person_id;

create or replace view public.v_sales_order_lines with (security_invoker = true) as
select l.id, so.id order_id, so.name order_no, so.transaction_date, so.delivery_date, so.po_no, so.status,
       so.customer_id, c.code customer_code, c.name customer_name,
       l.item_id, i.code item_code, i.name item_name, i.stock_uom,
       l.qty, l.delivered_qty, greatest(l.qty - l.delivered_qty, 0) pending_qty, l.rate,
       l.amount, round(greatest(l.qty - l.delivered_qty, 0) * l.rate * (1 - coalesce(l.discount_percent, 0) / 100), 2) pending_amount,
       so.sales_person_id, coalesce(sp.name, '(Tanpa salesman)') sales_person_name
  from public.sales_order_items l
  join public.sales_orders so on so.id = l.parent_id and so.docstatus = 1
  join public.customers c on c.id = so.customer_id
  join public.items i on i.id = l.item_id
  left join public.sales_persons sp on sp.id = so.sales_person_id;

create or replace view public.v_delivery_lines with (security_invoker = true) as
select l.id, dn.id delivery_id, dn.name delivery_no, dn.posting_date, dn.vehicle_no, dn.driver_name,
       dn.customer_id, c.code customer_code, c.name customer_name, so.name order_no,
       l.item_id, i.code item_code, i.name item_name, i.stock_uom,
       coalesce(nullif(l.batch_allocation, ''), l.batch_no) batch_no, l.qty, w.code warehouse_code,
       dn.sales_person_id, coalesce(sp.name, '(Tanpa salesman)') sales_person_name
  from public.delivery_note_items l
  join public.delivery_notes dn on dn.id = l.parent_id and dn.docstatus = 1
  join public.customers c on c.id = dn.customer_id
  join public.items i on i.id = l.item_id
  left join public.sales_orders so on so.id = dn.sales_order_id
  left join public.warehouses w on w.id = coalesce(l.warehouse_id, dn.set_warehouse_id)
  left join public.sales_persons sp on sp.id = dn.sales_person_id;

do $$ declare v text; begin
  foreach v in array array['v_sales_invoices','v_sales_lines','v_sales_order_lines','v_delivery_lines'] loop
    execute format('revoke all on public.%I from anon', v);
    execute format('grant select on public.%I to authenticated', v);
  end loop;
end $$;

-- kode otomatis SLS-0001 (pakai set_master_code yang sama dengan Customer/Supplier)
do $$ declare d text; begin
  d := pg_get_functiondef('public.set_master_code'::regproc);
  if position('sales_persons' in d) = 0 then
    d := replace(d, $q$when 'customers'  then 'CUS'$q$, $q$when 'customers'  then 'CUS'
    when 'sales_persons' then 'SLS'$q$);
    execute d;
  end if;
end $$;
drop trigger if exists sales_persons_code on public.sales_persons;
create trigger sales_persons_code before insert or update of code on public.sales_persons for each row execute function public.set_master_code();
