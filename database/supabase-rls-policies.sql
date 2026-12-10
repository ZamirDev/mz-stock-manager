-- Run this in Supabase Dashboard > SQL Editor.
-- These policies allow your Expo app's anon client to manage stock, sales,
-- and sale items. This is convenient for a private/internal app, but do not
-- use public anon write access for a public production app without auth.

alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.products to anon, authenticated;
grant select, insert on public.sales to anon, authenticated;
grant select, insert on public.sale_items to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

drop policy if exists "products_select_all" on public.products;
drop policy if exists "products_insert_all" on public.products;
drop policy if exists "products_update_all" on public.products;
drop policy if exists "products_delete_all" on public.products;

create policy "products_select_all"
on public.products
for select
to anon, authenticated
using (true);

create policy "products_insert_all"
on public.products
for insert
to anon, authenticated
with check (true);

create policy "products_update_all"
on public.products
for update
to anon, authenticated
using (true)
with check (true);

create policy "products_delete_all"
on public.products
for delete
to anon, authenticated
using (true);

drop policy if exists "sales_select_all" on public.sales;
drop policy if exists "sales_insert_all" on public.sales;

create policy "sales_select_all"
on public.sales
for select
to anon, authenticated
using (true);

create policy "sales_insert_all"
on public.sales
for insert
to anon, authenticated
with check (true);

drop policy if exists "sale_items_select_all" on public.sale_items;
drop policy if exists "sale_items_insert_all" on public.sale_items;

create policy "sale_items_select_all"
on public.sale_items
for select
to anon, authenticated
using (true);

create policy "sale_items_insert_all"
on public.sale_items
for insert
to anon, authenticated
with check (true);
