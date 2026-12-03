-- =====================================================================
-- 0022 ALUR PEMBELIAN
--   - Penerimaan Barang: centang "Nota/faktur supplier ikut datang" (+ No. Nota
--     Supplier, Jatuh Tempo). Saat disubmit, Faktur Pembelian dibuat & disubmit
--     otomatis dalam transaksi yang sama; bila gagal, submit penerimaan batal.
--   - Status Penerimaan Barang: Belum Ditagih / Sudah Ditagih (ikut faktur).
--   - Status Retur Pembelian saat submit: Selesai.
--   submit_doc / cancel_doc disalin dari definisi yang berjalan di produksi
--   (3 Des 2026) lalu ditambah cabang Pembelian; cabang lain tidak berubah.
-- =====================================================================

alter table public.purchase_receipts
  add column if not exists invoice_received boolean not null default false,
  add column if not exists bill_no text,
  add column if not exists bill_due_date date;

-- Buat & submit Faktur Pembelian dari Penerimaan Barang yang sudah tersubmit
create or replace function public._auto_invoice_from_receipt(p_pr uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr public.purchase_receipts; v_id uuid; v_terms int;
begin
  select * into pr from public.purchase_receipts where id = p_pr;
  select payment_terms_days into v_terms from public.suppliers where id = pr.supplier_id;
  insert into public.purchase_invoices (supplier_id, purchase_receipt_id, ppn_percent, company_id,
                                        posting_date, due_date, bill_no, remarks)
  values (pr.supplier_id, pr.id, pr.ppn_percent, pr.company_id, pr.posting_date,
          coalesce(pr.bill_due_date, pr.posting_date + coalesce(v_terms, 0)),
          pr.bill_no, 'Otomatis dari ' || pr.name)
  returning id into v_id;
  insert into public.purchase_invoice_items (parent_id, idx, item_id, qty, rate)
  select v_id, idx, item_id, qty, rate from public.purchase_receipt_items where parent_id = p_pr;
  perform public.submit_doc('purchase_invoices', v_id);
  return v_id;
end $$;
revoke execute on function public._auto_invoice_from_receipt(uuid) from public, anon, authenticated;

create or replace function public.submit_doc(p_doctype text, p_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $function$
declare v_ds int; v_name text; v_status text; v_child text := public._child_of(p_doctype); v_n int;
        v_link uuid; d jsonb;
begin
  if v_child is null then raise exception 'Doctype % tidak bisa disubmit', p_doctype; end if;
  perform public.require_perm(p_doctype, 'submit');
  execute format('select docstatus, name, to_jsonb(t) from public.%I t where id = $1 for update', p_doctype)
    into v_ds, v_name, d using p_id;
  if v_ds is null then raise exception 'Dokumen tidak ditemukan'; end if;
  if v_ds <> 0 then raise exception 'Dokumen % bukan Draft', v_name; end if;
  if p_doctype <> 'payment_entries' then
    execute format('select count(*) from public.%I where parent_id = $1', v_child) into v_n using p_id;
    if v_n = 0 then raise exception 'Dokumen % belum punya baris', v_name; end if;
  end if;

  -- Penerimaan Barang dengan nota ikut datang: cek nomor nota & izin faktur sebelum apa pun diproses
  if p_doctype = 'purchase_receipts' and coalesce((d->>'invoice_received')::boolean, false) then
    if coalesce(btrim(d->>'bill_no'), '') = '' then
      raise exception 'Isi No. Nota Supplier, atau hapus centang "Nota/faktur supplier ikut datang".';
    end if;
    if not public.has_perm('purchase_invoices', 'submit') then
      raise exception 'Anda tidak punya izin membuat Faktur Pembelian. Hapus centang "Nota/faktur supplier ikut datang", atau minta bagian keuangan mencatat fakturnya.';
    end if;
  end if;

  perform public._check_posting_date(
    coalesce((d->>'posting_date')::date, (d->>'transaction_date')::date),
    coalesce((d->>'is_opening')::boolean, false) or d->>'voucher_type' = 'Saldo Awal');

  perform set_config('app.bypass', 'on', true);

  v_status := 'Submitted';
  case p_doctype
    when 'stock_entries'     then perform public._submit_stock_entry(p_id);
    when 'purchase_receipts' then perform public._submit_purchase_receipt(p_id); v_status := 'Belum Ditagih';
    when 'delivery_notes'    then perform public._submit_delivery_note(p_id);
    when 'payment_entries'   then perform public._submit_payment_entry(p_id);
    when 'journal_entries'   then perform public._submit_journal_entry(p_id);
    when 'sales_returns'     then perform public._submit_sales_return(p_id);
    when 'purchase_returns'  then perform public._submit_purchase_return(p_id); v_status := 'Selesai';
    when 'stock_reconciliations' then perform public._submit_stock_reconciliation(p_id);
    when 'boms'              then perform public._submit_bom(p_id); v_status := 'Disetujui';
    when 'work_orders'       then perform public._submit_work_order(p_id); v_status := 'Selesai';
    when 'purchase_orders'   then
      perform public._check_approved_vendor((d->>'supplier_id')::uuid, 'purchase_order_items', p_id);
      v_status := 'Menunggu Penerimaan';
    when 'sales_orders'      then
      perform public._check_credit_limit(p_id);
      v_status := 'Menunggu Pengiriman';
    when 'sales_invoices'    then
      v_link := (d->>'delivery_note_id')::uuid;
      if v_link is not null and exists (select 1 from public.sales_invoices
           where delivery_note_id = v_link and docstatus = 1 and id <> p_id) then
        raise exception 'Delivery Note ini sudah ditagih di invoice lain';
      end if;
      v_status := 'Belum Dibayar';
    when 'purchase_invoices' then
      v_link := (d->>'purchase_receipt_id')::uuid;
      if v_link is not null and exists (select 1 from public.purchase_invoices
           where purchase_receipt_id = v_link and docstatus = 1 and id <> p_id) then
        raise exception 'Purchase Receipt ini sudah ditagih di invoice lain';
      end if;
      v_status := 'Belum Dibayar';
    else null;
  end case;

  execute format('update public.%I set docstatus = 1, status = $2 where id = $1', p_doctype) using p_id, v_status;
  if p_doctype = 'purchase_orders' then perform public._update_po_status(p_id); end if;
  if p_doctype = 'sales_orders'    then perform public._update_so_status(p_id); end if;
  if p_doctype not in ('purchase_orders','sales_orders','boms') then perform public._post_gl(p_doctype, p_id); end if;
  if p_doctype = 'purchase_invoices' and v_link is not null then
    update public.purchase_receipts set status = 'Sudah Ditagih' where id = v_link and docstatus = 1;
  end if;

  perform set_config('app.bypass', 'off', true);

  -- Faktur otomatis (setelah penerimaan selesai diproses; masih dalam transaksi yang sama)
  if p_doctype = 'purchase_receipts' and coalesce((d->>'invoice_received')::boolean, false) then
    perform public._auto_invoice_from_receipt(p_id);
  end if;
  return v_name;
end $function$;

create or replace function public.cancel_doc(p_doctype text, p_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $function$
declare v_ds int; v_name text; v_dep text; r record; v_link uuid; d jsonb;
begin
  if public._child_of(p_doctype) is null then raise exception 'Doctype % tidak bisa dibatalkan', p_doctype; end if;
  perform public.require_perm(p_doctype, 'cancel');
  execute format('select docstatus, name, to_jsonb(t) from public.%I t where id = $1 for update', p_doctype)
    into v_ds, v_name, d using p_id;
  if v_ds is distinct from 1 then raise exception 'Hanya dokumen yang sudah Submit yang bisa dibatalkan'; end if;
  perform public._check_posting_date(coalesce((d->>'posting_date')::date, (d->>'transaction_date')::date), true);

  v_dep := case p_doctype
    when 'purchase_orders'   then (select string_agg(name, ', ') from public.purchase_receipts where purchase_order_id = p_id and docstatus = 1)
    when 'purchase_receipts' then (select string_agg(name, ', ') from public.purchase_invoices where purchase_receipt_id = p_id and docstatus = 1)
    when 'sales_orders'      then (select string_agg(name, ', ') from public.delivery_notes where sales_order_id = p_id and docstatus = 1)
    when 'delivery_notes'    then (select string_agg(name, ', ') from public.sales_invoices where delivery_note_id = p_id and docstatus = 1)
    when 'sales_invoices'    then (select string_agg(distinct pe.name, ', ') from public.payment_entries pe
                                     join public.payment_entry_references x on x.parent_id = pe.id
                                    where x.sales_invoice_id = p_id and pe.docstatus = 1)
    when 'purchase_invoices' then (select string_agg(distinct pe.name, ', ') from public.payment_entries pe
                                     join public.payment_entry_references x on x.parent_id = pe.id
                                    where x.purchase_invoice_id = p_id and pe.docstatus = 1)
  end;
  if p_doctype = 'boms' then
    v_dep := (select string_agg(name, ', ') from public.work_orders where bom_id = p_id and docstatus = 1);
  end if;
  if v_dep is null and p_doctype = 'sales_invoices' then
    v_dep := (select string_agg(name, ', ') from public.sales_returns where sales_invoice_id = p_id and docstatus = 1);
  elsif v_dep is null and p_doctype = 'purchase_invoices' then
    v_dep := (select string_agg(name, ', ') from public.purchase_returns where purchase_invoice_id = p_id and docstatus = 1);
  end if;
  if v_dep is not null then
    raise exception 'Tidak bisa membatalkan %: masih dipakai oleh %. Batalkan dokumen tersebut dulu.', v_name, v_dep;
  end if;

  perform set_config('app.bypass', 'on', true);

  if p_doctype in ('stock_entries','purchase_receipts','delivery_notes','stock_reconciliations','work_orders','sales_returns','purchase_returns') then
    perform public._reverse_sle(p_doctype, p_id);
  end if;
  perform public._reverse_gl(p_doctype, p_id);

  if p_doctype = 'purchase_receipts' then
    for r in select po_item_id, qty from public.purchase_receipt_items where parent_id = p_id and po_item_id is not null loop
      update public.purchase_order_items set received_qty = received_qty - r.qty where id = r.po_item_id;
    end loop;
    v_link := (d->>'purchase_order_id')::uuid;
    if v_link is not null then perform public._update_po_status(v_link); end if;
  elsif p_doctype = 'delivery_notes' then
    for r in select so_item_id, qty from public.delivery_note_items where parent_id = p_id and so_item_id is not null loop
      update public.sales_order_items set delivered_qty = delivered_qty - r.qty where id = r.so_item_id;
    end loop;
    v_link := (d->>'sales_order_id')::uuid;
    if v_link is not null then perform public._update_so_status(v_link); end if;
  elsif p_doctype in ('sales_returns','purchase_returns') then
    perform public._cancel_return(p_doctype, p_id);
  elsif p_doctype = 'payment_entries' then
    perform public._cancel_payment_entry(p_id);
  end if;

  execute format('update public.%I set docstatus = 2, status = ''Dibatalkan'' where id = $1', p_doctype) using p_id;

  -- Faktur Pembelian dibatalkan: penerimaannya kembali Belum Ditagih bila tak ada faktur tersubmit lain
  if p_doctype = 'purchase_invoices' then
    v_link := (d->>'purchase_receipt_id')::uuid;
    if v_link is not null and not exists (select 1 from public.purchase_invoices
         where purchase_receipt_id = v_link and docstatus = 1) then
      update public.purchase_receipts set status = 'Belum Ditagih' where id = v_link and docstatus = 1;
    end if;
  end if;

  perform set_config('app.bypass', 'off', true);
  return v_name;
end $function$;

-- Status lama: Submitted -> Belum/Sudah Ditagih (penerimaan), Selesai (retur pembelian)
do $$ begin
  perform set_config('app.bypass', 'on', true);
  update public.purchase_receipts pr
     set status = case when exists (select 1 from public.purchase_invoices pi
                                     where pi.purchase_receipt_id = pr.id and pi.docstatus = 1)
                       then 'Sudah Ditagih' else 'Belum Ditagih' end
   where pr.docstatus = 1 and pr.status = 'Submitted';
  update public.purchase_returns set status = 'Selesai' where docstatus = 1 and status = 'Submitted';
  perform set_config('app.bypass', 'off', true);
end $$;
