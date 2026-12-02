-- 0020: CV. Sekar Jaya Abadi tidak memungut PPN -> nilai bawaan PPN dokumen baru 0%
alter table public.sales_orders      alter column ppn_percent set default 0;
alter table public.delivery_notes    alter column ppn_percent set default 0;
alter table public.sales_invoices    alter column ppn_percent set default 0;
alter table public.sales_returns     alter column ppn_percent set default 0;
alter table public.purchase_orders   alter column ppn_percent set default 0;
alter table public.purchase_receipts alter column ppn_percent set default 0;
alter table public.purchase_invoices alter column ppn_percent set default 0;
alter table public.purchase_returns  alter column ppn_percent set default 0;
