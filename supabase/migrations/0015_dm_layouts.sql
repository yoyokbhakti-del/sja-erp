-- =====================================================================
-- 0015 PENGATURAN CETAK DOT-MATRIX (Epson LX-310): tata letak mode teks
--   per jenis dokumen (mis. Surat Jalan). Satu baris per doctype.
--   Hak akses mengikuti Desain Cetakan (print_designs).
-- =====================================================================
create table if not exists public.dm_layouts (
  doctype    text primary key check (doctype in ('delivery_notes','sales_invoices','purchase_orders','purchase_receipts','payment_entries')),
  config     jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.dm_layouts enable row level security;
drop policy if exists dm_layouts_read on public.dm_layouts;
drop policy if exists dm_layouts_insert on public.dm_layouts;
drop policy if exists dm_layouts_update on public.dm_layouts;
drop policy if exists dm_layouts_delete on public.dm_layouts;
create policy dm_layouts_read   on public.dm_layouts for select to authenticated using (public.has_perm('print_designs', 'read'));
create policy dm_layouts_insert on public.dm_layouts for insert to authenticated with check (public.has_perm('print_designs', 'write'));
create policy dm_layouts_update on public.dm_layouts for update to authenticated using (public.has_perm('print_designs', 'write')) with check (public.has_perm('print_designs', 'write'));
create policy dm_layouts_delete on public.dm_layouts for delete to authenticated using (public.has_perm('print_designs', 'write'));
grant select, insert, update, delete on public.dm_layouts to authenticated;
