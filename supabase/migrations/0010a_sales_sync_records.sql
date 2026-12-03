-- =====================================================================
-- 0010a SINKRONISASI APP SALES ORDER (PWA) — diterapkan ke DB 3 Nov 2026
--   Disalin apa adanya dari supabase_migrations.schema_migrations
--   (versi 20261103132055, nama 'sales_sync_records') pada 3 Des 2026.
-- =====================================================================
create table public.sales_sync_records (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('order','customer','admin_wa','setting')),
  id text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

create index sales_sync_records_user_updated_idx on public.sales_sync_records (user_id, updated_at);

alter table public.sales_sync_records enable row level security;

create policy sales_sync_select on public.sales_sync_records
  for select to authenticated using (user_id = (select auth.uid()));
create policy sales_sync_insert on public.sales_sync_records
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy sales_sync_update on public.sales_sync_records
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.sales_sync_records from anon;
revoke all on public.sales_sync_records from authenticated;
grant select, insert, update on public.sales_sync_records to authenticated;

create or replace function public.sales_sync_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger sales_sync_touch_trg before insert or update on public.sales_sync_records
  for each row execute function public.sales_sync_touch();

alter publication supabase_realtime add table public.sales_sync_records;