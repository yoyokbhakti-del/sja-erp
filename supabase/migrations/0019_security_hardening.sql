-- 0019: pengerasan keamanan (sudah diterapkan ke project sja-erp pada 2 Des 2026)

-- 1. Helper internal: tidak boleh dipanggil langsung lewat API
revoke execute on function public._cancel_return(text, uuid),
  public._submit_sales_return(uuid), public._submit_purchase_return(uuid),
  public._acc_or(text, text), public._default_sales_person(),
  public.set_item_price_label()
from public, anon, authenticated;

-- 2. Fungsi yang sudah cek izin: tutup untuk pengunjung yang belum login
revoke execute on function public.apply_selling_prices(uuid),
  public.get_selling_rate(uuid, uuid, numeric, date),
  public.load_stock_reconciliation(uuid), public.load_work_order_items(uuid),
  public.make_purchase_return(uuid), public.make_sales_return(uuid),
  public.make_work_order(uuid)
from public, anon;

-- 3. Tabel sisa app lain yang terbuka (hanya ada di DB produksi; dilewati di DB baru)
do $$
declare t text;
begin
  foreach t in array array['transactions', 'transfers', 'budgets'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- 4. Kunci search_path
alter function public._child_of set search_path = public;
alter function public.wo_set_item set search_path = public;

-- 5. Fungsi baru ke depan tidak otomatis bisa dieksekusi anon
alter default privileges in schema public revoke execute on functions from public, anon;
