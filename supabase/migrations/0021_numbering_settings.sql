-- =====================================================================
-- 0021 PENGATURAN PENOMORAN DOKUMEN
--   Format nomor per jenis dokumen diatur dari menu Pengaturan -> Penomoran
--   Dokumen. Susunan: awalan + pemisah + tahun + bulan + nomor urut,
--   mis. 'INV. 26120001'. Tanpa angka romawi (keputusan pemilik).
--   - Tanggal acuan = tanggal dokumen (posting_date / transaction_date),
--     kalau tidak ada = hari ini (Asia/Jakarta).
--   - Penghitung di naming_series dengan kunci '<tabel>|<periode>'
--     (awalan tidak ikut kunci, jadi ganti awalan tidak mengulang dari 1).
--   - Nomor yang sudah terpakai dilewati.
--   - Dokumen lama tidak diubah. Tabel tanpa baris pengaturan tetap memakai
--     format lama PREFIX-YYYY-00001.
-- =====================================================================

create table if not exists public.numbering_settings (
  doctype      text primary key check (doctype in (
                 'sales_orders','delivery_notes','sales_invoices','sales_returns',
                 'purchase_orders','purchase_receipts','purchase_invoices','purchase_returns',
                 'payment_entries','journal_entries','stock_entries','stock_reconciliations',
                 'boms','work_orders')),
  prefix       text not null check (length(prefix) between 1 and 15 and prefix = btrim(prefix)),
  separator    text not null default ' ' check (separator in ('', ' ', '-', '/', '.')),
  year_format  text not null default 'YY' check (year_format in ('none', 'YY', 'YYYY')),
  month_format text not null default 'MM' check (month_format in ('none', 'MM')),
  digits       int  not null default 4 check (digits between 3 and 8),
  reset        text not null default 'monthly' check (reset in ('never', 'yearly', 'monthly')),
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid()
);

create or replace function public.numbering_settings_touch()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists numbering_settings_touch on public.numbering_settings;
create trigger numbering_settings_touch before update on public.numbering_settings
  for each row execute function public.numbering_settings_touch();
drop trigger if exists numbering_settings_audit on public.numbering_settings;
create trigger numbering_settings_audit after insert or update or delete on public.numbering_settings
  for each row execute function public.audit_trigger();

alter table public.numbering_settings enable row level security;
drop policy if exists numbering_settings_read   on public.numbering_settings;
drop policy if exists numbering_settings_insert on public.numbering_settings;
drop policy if exists numbering_settings_update on public.numbering_settings;
drop policy if exists numbering_settings_delete on public.numbering_settings;
create policy numbering_settings_read   on public.numbering_settings for select to authenticated using (true);
create policy numbering_settings_insert on public.numbering_settings for insert to authenticated with check (public.has_perm('numbering', 'write'));
create policy numbering_settings_update on public.numbering_settings for update to authenticated using (public.has_perm('numbering', 'write')) with check (public.has_perm('numbering', 'write'));
create policy numbering_settings_delete on public.numbering_settings for delete to authenticated using (public.has_perm('numbering', 'write'));
revoke all on public.numbering_settings from anon;
grant select, insert, update, delete on public.numbering_settings to authenticated;

-- Kunci periode penghitung: '2612' (bulanan), '26' (tahunan), 'all' (tidak pernah)
create or replace function public.numbering_period_key(s public.numbering_settings, d date)
returns text language sql immutable set search_path = public as $$
  select case s.reset when 'monthly' then to_char(d, 'YYMM') when 'yearly' then to_char(d, 'YY') else 'all' end
$$;

-- Susun nomor dari pengaturan, tanggal acuan, dan nomor urut
create or replace function public.format_doc_name(s public.numbering_settings, d date, n int)
returns text language sql immutable set search_path = public as $$
  select s.prefix || s.separator
      || case s.year_format when 'YY' then to_char(d, 'YY') when 'YYYY' then to_char(d, 'YYYY') else '' end
      || case s.month_format when 'MM' then to_char(d, 'MM') else '' end
      || lpad(n::text, greatest(s.digits, length(n::text)), '0')
$$;

-- Trigger penomoran (dipakai 14 tabel lewat _setup_doc; argumen = awalan format lama)
create or replace function public.set_doc_name()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s public.numbering_settings;
  d date;
  v_key text;
  v_n int;
  v_name text;
  v_taken boolean;
begin
  if new.name is not null and new.name <> '' then return new; end if;

  select * into s from public.numbering_settings where doctype = tg_table_name;
  if not found then
    new.name := public.next_name(tg_argv[0]);
    return new;
  end if;

  d := coalesce((to_jsonb(new)->>'posting_date')::date,
                (to_jsonb(new)->>'transaction_date')::date,
                (now() at time zone 'Asia/Jakarta')::date);
  v_key := tg_table_name || '|' || public.numbering_period_key(s, d);
  loop
    insert into public.naming_series (key, current) values (v_key, 1)
    on conflict (key) do update set current = naming_series.current + 1
    returning current into v_n;
    v_name := public.format_doc_name(s, d, v_n);
    execute format('select exists (select 1 from public.%I where name = $1)', tg_table_name) into v_taken using v_name;
    exit when not v_taken;   -- lewati nomor yang sudah dipakai
  end loop;
  new.name := v_name;
  return new;
end $$;

-- Angka penghitung per jenis dokumen & periode, untuk pratinjau "Nomor berikutnya"
create or replace function public.numbering_counters()
returns table (doctype text, period text, current int)
language sql stable security definer set search_path = public as $$
  select split_part(key, '|', 1), split_part(key, '|', 2), current
    from public.naming_series where key like '%|%'
$$;

revoke execute on function public.numbering_period_key(public.numbering_settings, date) from public, anon;
revoke execute on function public.format_doc_name(public.numbering_settings, date, int) from public, anon;
revoke execute on function public.numbering_counters() from public, anon;
revoke execute on function public.numbering_settings_touch() from public, anon, authenticated;
revoke execute on function public.set_doc_name() from public, anon, authenticated;
grant execute on function public.numbering_counters() to authenticated;

-- Pengaturan awal (format pemilik: 'SO. 26120001')
insert into public.numbering_settings (doctype, prefix) values
  ('sales_orders', 'SO.'), ('delivery_notes', 'SJ.'), ('sales_invoices', 'INV.'), ('sales_returns', 'RJ.'),
  ('purchase_orders', 'PO.'), ('purchase_receipts', 'PB.'), ('purchase_invoices', 'FB.'), ('purchase_returns', 'RB.'),
  ('payment_entries', 'PAY.'), ('journal_entries', 'JU.'), ('stock_entries', 'MS.'), ('stock_reconciliations', 'OPN.'),
  ('boms', 'BOM.'), ('work_orders', 'WO.')
on conflict (doctype) do nothing;
