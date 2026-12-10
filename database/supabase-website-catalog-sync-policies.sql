-- Run this in the MZ WEBSITE Supabase project (apohhgoopkizrvrzzymv)
-- Allows the stock-manager app (anon key) to publish/update/delete products on the website.
-- Use this only if you want automatic sync from stock-manager without admin login.

alter table public.products enable row level security;
alter table public.categories enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.products to anon, authenticated;
grant select, insert, update, delete on public.categories to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

drop policy if exists "products_public_select" on public.products;
drop policy if exists "products_anon_insert" on public.products;
drop policy if exists "products_anon_update" on public.products;
drop policy if exists "products_anon_delete" on public.products;

create policy "products_public_select" on public.products for select to anon, authenticated using (true);
create policy "products_anon_insert" on public.products for insert to anon, authenticated with check (true);
create policy "products_anon_update" on public.products for update to anon, authenticated using (true) with check (true);
create policy "products_anon_delete" on public.products for delete to anon, authenticated using (true);

drop policy if exists "categories_public_select" on public.categories;
drop policy if exists "categories_anon_insert" on public.categories;
drop policy if exists "categories_anon_update" on public.categories;
drop policy if exists "categories_anon_delete" on public.categories;

create policy "categories_public_select" on public.categories for select to anon, authenticated using (true);
create policy "categories_anon_insert" on public.categories for insert to anon, authenticated with check (true);
create policy "categories_anon_update" on public.categories for update to anon, authenticated using (true) with check (true);
create policy "categories_anon_delete" on public.categories for delete to anon, authenticated using (true);
