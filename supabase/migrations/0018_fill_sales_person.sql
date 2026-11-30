-- =====================================================================
-- 0018 Isi massal Tenaga Penjualan pada transaksi lama dari sales bawaan
--   Customer. Hanya mengisi yang masih kosong; bisa dijalankan berulang
--   (tombol di daftar Tenaga Penjualan).
-- =====================================================================
create or replace function public.fill_sales_person_from_customer()
returns text language plpgsql security definer set search_path = public as $$
declare a int; b int; c int; d int;
begin
  perform public.require_perm('sales_persons', 'write');
  perform set_config('app.bypass', 'on', true);   -- dokumen submitted: hanya kolom sales_person_id yang diubah
  update public.sales_orders x set sales_person_id = cu.sales_person_id
    from public.customers cu where cu.id = x.customer_id and x.sales_person_id is null and cu.sales_person_id is not null;
  get diagnostics a = row_count;
  update public.delivery_notes x set sales_person_id = cu.sales_person_id
    from public.customers cu where cu.id = x.customer_id and x.sales_person_id is null and cu.sales_person_id is not null;
  get diagnostics b = row_count;
  update public.sales_invoices x set sales_person_id = cu.sales_person_id
    from public.customers cu where cu.id = x.customer_id and x.sales_person_id is null and cu.sales_person_id is not null;
  get diagnostics c = row_count;
  update public.sales_returns x set sales_person_id = cu.sales_person_id
    from public.customers cu where cu.id = x.customer_id and x.sales_person_id is null and cu.sales_person_id is not null;
  get diagnostics d = row_count;
  perform set_config('app.bypass', '', true);
  return format('Terisi: %s Sales Order, %s Surat Jalan, %s Faktur, %s Retur. Dokumen yang sudah punya Tenaga Penjualan tidak diubah; customer tanpa sales bawaan dilewati.', a, b, c, d);
end $$;
revoke all on function public.fill_sales_person_from_customer() from public, anon;
grant execute on function public.fill_sales_person_from_customer() to authenticated;
