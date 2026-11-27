-- =====================================================================
-- 0016 VIEW LAPORAN: penjualan, pembelian, produksi, mutasi stok.
--   Semua view security_invoker -> mengikuti RLS tabel asalnya.
-- =====================================================================

-- ---------------- PENJUALAN ----------------
create or replace view public.v_sales_invoices with (security_invoker = true) as
select si.id, si.name, si.posting_date, si.due_date, si.faktur_pajak_no, si.status, si.is_opening,
       si.customer_id, c.code customer_code, c.name customer_name, c.customer_group,
       si.total_qty, si.net_total, si.tax_amount, si.grand_total, si.outstanding_amount,
       si.grand_total - si.outstanding_amount paid_amount, si.remarks
  from public.sales_invoices si join public.customers c on c.id = si.customer_id
 where si.docstatus = 1;

create or replace view public.v_sales_lines with (security_invoker = true) as
select l.id, si.id invoice_id, si.name invoice_no, si.posting_date,
       si.customer_id, c.code customer_code, c.name customer_name, c.customer_group,
       l.item_id, i.code item_code, i.name item_name, i.brand, g.name item_group, i.stock_uom,
       l.qty, l.rate, l.discount_percent, l.qty * l.rate gross_amount,
       l.qty * l.rate - l.amount discount_amount, l.amount
  from public.sales_invoice_items l
  join public.sales_invoices si on si.id = l.parent_id and si.docstatus = 1 and not coalesce(si.is_opening, false)
  join public.customers c on c.id = si.customer_id
  join public.items i on i.id = l.item_id
  left join public.item_groups g on g.id = i.item_group_id;

create or replace view public.v_sales_order_lines with (security_invoker = true) as
select l.id, so.id order_id, so.name order_no, so.transaction_date, so.delivery_date, so.po_no, so.status,
       so.customer_id, c.code customer_code, c.name customer_name,
       l.item_id, i.code item_code, i.name item_name, i.stock_uom,
       l.qty, l.delivered_qty, greatest(l.qty - l.delivered_qty, 0) pending_qty, l.rate,
       l.amount, round(greatest(l.qty - l.delivered_qty, 0) * l.rate * (1 - coalesce(l.discount_percent, 0) / 100), 2) pending_amount
  from public.sales_order_items l
  join public.sales_orders so on so.id = l.parent_id and so.docstatus = 1
  join public.customers c on c.id = so.customer_id
  join public.items i on i.id = l.item_id;

create or replace view public.v_delivery_lines with (security_invoker = true) as
select l.id, dn.id delivery_id, dn.name delivery_no, dn.posting_date, dn.vehicle_no, dn.driver_name,
       dn.customer_id, c.code customer_code, c.name customer_name, so.name order_no,
       l.item_id, i.code item_code, i.name item_name, i.stock_uom,
       coalesce(nullif(l.batch_allocation, ''), l.batch_no) batch_no, l.qty, w.code warehouse_code
  from public.delivery_note_items l
  join public.delivery_notes dn on dn.id = l.parent_id and dn.docstatus = 1
  join public.customers c on c.id = dn.customer_id
  join public.items i on i.id = l.item_id
  left join public.sales_orders so on so.id = dn.sales_order_id
  left join public.warehouses w on w.id = coalesce(l.warehouse_id, dn.set_warehouse_id);

-- ---------------- PEMBELIAN ----------------
create or replace view public.v_purchase_invoices with (security_invoker = true) as
select pi.id, pi.name, pi.posting_date, pi.due_date, pi.bill_no, pi.faktur_pajak_no, pi.status, pi.is_opening,
       pi.supplier_id, s.code supplier_code, s.name supplier_name, s.supplier_group,
       pi.total_qty, pi.net_total, pi.tax_amount, pi.grand_total, pi.outstanding_amount,
       pi.grand_total - pi.outstanding_amount paid_amount, pi.remarks
  from public.purchase_invoices pi join public.suppliers s on s.id = pi.supplier_id
 where pi.docstatus = 1;

create or replace view public.v_purchase_lines with (security_invoker = true) as
select l.id, pi.id invoice_id, pi.name invoice_no, pi.bill_no, pi.posting_date,
       pi.supplier_id, s.code supplier_code, s.name supplier_name,
       l.item_id, i.code item_code, i.name item_name, i.item_type, g.name item_group, i.stock_uom,
       l.qty, l.rate, l.discount_percent, l.qty * l.rate gross_amount,
       l.qty * l.rate - l.amount discount_amount, l.amount
  from public.purchase_invoice_items l
  join public.purchase_invoices pi on pi.id = l.parent_id and pi.docstatus = 1 and not coalesce(pi.is_opening, false)
  join public.suppliers s on s.id = pi.supplier_id
  join public.items i on i.id = l.item_id
  left join public.item_groups g on g.id = i.item_group_id;

create or replace view public.v_purchase_order_lines with (security_invoker = true) as
select l.id, po.id order_id, po.name order_no, po.transaction_date, po.schedule_date, po.status,
       po.supplier_id, s.code supplier_code, s.name supplier_name,
       l.item_id, i.code item_code, i.name item_name, i.stock_uom,
       l.qty, l.received_qty, greatest(l.qty - l.received_qty, 0) pending_qty, l.rate,
       l.amount, round(greatest(l.qty - l.received_qty, 0) * l.rate * (1 - coalesce(l.discount_percent, 0) / 100), 2) pending_amount
  from public.purchase_order_items l
  join public.purchase_orders po on po.id = l.parent_id and po.docstatus = 1
  join public.suppliers s on s.id = po.supplier_id
  join public.items i on i.id = l.item_id;

create or replace view public.v_receipt_lines with (security_invoker = true) as
select l.id, pr.id receipt_id, pr.name receipt_no, pr.posting_date, pr.supplier_delivery_note,
       pr.supplier_id, s.code supplier_code, s.name supplier_name, po.name order_no,
       l.item_id, i.code item_code, i.name item_name, i.item_type, i.stock_uom,
       l.batch_no, l.mfg_date, l.expiry_date, l.qty, l.rate, l.amount, w.code warehouse_code
  from public.purchase_receipt_items l
  join public.purchase_receipts pr on pr.id = l.parent_id and pr.docstatus = 1
  join public.suppliers s on s.id = pr.supplier_id
  join public.items i on i.id = l.item_id
  left join public.purchase_orders po on po.id = pr.purchase_order_id
  left join public.warehouses w on w.id = coalesce(l.warehouse_id, pr.set_warehouse_id);

-- ---------------- PRODUKSI ----------------
create or replace view public.v_work_orders with (security_invoker = true) as
select wo.id, wo.name, wo.posting_date, wo.status, wo.docstatus, b.name bom_name,
       wo.item_id, i.code item_code, i.name item_name, i.stock_uom,
       wo.qty, wo.batch_no, wo.mfg_date, wo.expiry_date, wo.total_cost, wo.unit_cost,
       ws.code source_warehouse, wt.code target_warehouse, wo.remarks
  from public.work_orders wo
  join public.items i on i.id = wo.item_id
  left join public.boms b on b.id = wo.bom_id
  left join public.warehouses ws on ws.id = wo.source_warehouse_id
  left join public.warehouses wt on wt.id = wo.target_warehouse_id
 where wo.docstatus = 1;

create or replace view public.v_production_materials with (security_invoker = true) as
select l.id, wo.id work_order_id, wo.name work_order_no, wo.posting_date, wo.batch_no product_batch,
       p.code product_code, p.name product_name,
       l.item_id, i.code item_code, i.name item_name, i.item_type, i.stock_uom,
       coalesce(nullif(l.batch_allocation, ''), l.batch_no) batch_no, l.qty, l.rate, l.amount, w.code warehouse_code
  from public.work_order_items l
  join public.work_orders wo on wo.id = l.parent_id and wo.docstatus = 1
  join public.items p on p.id = wo.item_id
  join public.items i on i.id = l.item_id
  left join public.warehouses w on w.id = coalesce(l.warehouse_id, wo.source_warehouse_id);

-- ---------------- PERSEDIAAN: mutasi ----------------
create or replace view public.v_stock_moves with (security_invoker = true) as
select sl.id, sl.posting_date, sl.item_id, sl.item_code, sl.item_name, i.item_type, i.stock_uom,
       sl.warehouse_id, sl.warehouse_code, sl.batch_no, sl.voucher_type, sl.voucher_id, sl.voucher_no,
       greatest(sl.qty, 0) in_qty, greatest(-sl.qty, 0) out_qty, sl.qty,
       greatest(sl.stock_value_difference, 0) in_value, greatest(-sl.stock_value_difference, 0) out_value,
       sl.stock_value_difference
  from public.v_stock_ledger sl join public.items i on i.id = sl.item_id
 where not sl.is_cancelled;

do $$ declare v text; begin
  foreach v in array array['v_sales_invoices','v_sales_lines','v_sales_order_lines','v_delivery_lines','v_purchase_invoices',
    'v_purchase_lines','v_purchase_order_lines','v_receipt_lines','v_work_orders','v_production_materials','v_stock_moves'] loop
    execute format('revoke all on public.%I from anon, authenticated', v);
    execute format('grant select on public.%I to authenticated', v);
  end loop;
end $$;
