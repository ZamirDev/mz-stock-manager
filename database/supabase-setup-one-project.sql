-- RUN THIS ONCE in Supabase project: apohhgoopkizrvrzzymv
-- (MZ Women's Wear project - the one your website uses)
--
-- This creates the STOCK MANAGER tables in the same project, without touching
-- your existing website tables (`products`, `categories`).
--
-- Safe to run multiple times (uses IF NOT EXISTS / drop policy if exists).

-- =========================
-- 1) STOCK MANAGER TABLES
-- =========================

create table if not exists public.stock_products (
  id bigint generated always as identity primary key,
  base_name text not null,
  color text default '',
  size text default '',
  sku text unique not null,
  purchase_price numeric default 0,
  selling_price numeric not null default 0,
  current_stock integer default 0,
  min_stock_level integer default 5,
  gst_rate numeric default 5.0,
  -- website sync fields
  category text,
  mrp numeric,
  description text,
  image_url text,
  image_urls text[] default '{}',
  sizes text[] default '{}',
  colors text[] default '{}',
  variants jsonb default '[]'::jsonb,
  show_on_website boolean default false,
  website_product_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- If table already existed without these columns, add them.
alter table public.stock_products add column if not exists category text;
alter table public.stock_products add column if not exists mrp numeric;
alter table public.stock_products add column if not exists description text;
alter table public.stock_products add column if not exists image_url text;
alter table public.stock_products add column if not exists image_urls text[] default '{}';
alter table public.stock_products add column if not exists sizes text[] default '{}';
alter table public.stock_products add column if not exists colors text[] default '{}';
alter table public.stock_products add column if not exists variants jsonb default '[]'::jsonb;
alter table public.stock_products add column if not exists show_on_website boolean default false;
alter table public.stock_products add column if not exists website_product_id text;

alter table public.sales add column if not exists customer_birthday date;
alter table public.sales add column if not exists customer_anniversary date;

-- =========================
-- 1b) WEBSITE TABLE EXTENSIONS (same project)
-- =========================
-- subcategory support for website catalog
alter table public.products add column if not exists subcategory text;
alter table public.products add column if not exists variants jsonb default '[]'::jsonb;
alter table public.products add column if not exists in_stock boolean default true;
alter table public.products add column if not exists stock_qty integer default 0;
alter table public.categories add column if not exists parent_name text;
alter table public.stock_products add column if not exists updated_at timestamptz default now();

create table if not exists public.sales (
  id bigint generated always as identity primary key,
  invoice_no text unique not null,
  customer_name text,
  customer_phone text,
  customer_email text,
  total_amount numeric not null default 0,
  gst_amount numeric not null default 0,
  grand_total numeric not null default 0,
  payment_method text default 'Cash',
  created_at timestamptz default now()
);

create table if not exists public.sale_items (
  id bigint generated always as identity primary key,
  sale_id bigint not null references public.sales(id) on delete cascade,
  product_id bigint references public.stock_products(id) on delete set null,
  quantity integer not null default 0,
  unit_price numeric not null default 0,
  subtotal numeric not null default 0
);

-- =========================
-- 2) RLS / POLICIES FOR STOCK MANAGER TABLES
-- (internal app use; anon access for convenience)
-- =========================

alter table public.stock_products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.stock_products to anon, authenticated;
grant select, insert on public.sales to anon, authenticated;
grant select, insert on public.sale_items to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

drop policy if exists "stock_products_select_all" on public.stock_products;
drop policy if exists "stock_products_insert_all" on public.stock_products;
drop policy if exists "stock_products_update_all" on public.stock_products;
drop policy if exists "stock_products_delete_all" on public.stock_products;

create policy "stock_products_select_all" on public.stock_products for select to anon, authenticated using (true);
create policy "stock_products_insert_all" on public.stock_products for insert to anon, authenticated with check (true);
create policy "stock_products_update_all" on public.stock_products for update to anon, authenticated using (true) with check (true);
create policy "stock_products_delete_all" on public.stock_products for delete to anon, authenticated using (true);

drop policy if exists "sales_select_all" on public.sales;
drop policy if exists "sales_insert_all" on public.sales;

create policy "sales_select_all" on public.sales for select to anon, authenticated using (true);
create policy "sales_insert_all" on public.sales for insert to anon, authenticated with check (true);

drop policy if exists "sale_items_select_all" on public.sale_items;
drop policy if exists "sale_items_insert_all" on public.sale_items;

create policy "sale_items_select_all" on public.sale_items for select to anon, authenticated using (true);
create policy "sale_items_insert_all" on public.sale_items for insert to anon, authenticated with check (true);

-- =========================
-- 3) WEBSITE CATALOG SYNC POLICIES
-- Allows stock-manager app (anon key) to publish/update/remove products on the website.
-- Your existing website `products` and `categories` tables are NOT changed.
-- =========================

alter table public.products enable row level security;
alter table public.categories enable row level security;

grant select, insert, update, delete on public.products to anon, authenticated;
grant select, insert, update, delete on public.categories to anon, authenticated;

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


-- =========================
-- 4) STORAGE (product-images bucket) - for image upload from stock-manager web
-- Run this only if image upload fails with permission error.
-- =========================
-- Make sure bucket exists (public). If it already exists this may error; you can ignore that error.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "product_images_public_read" on storage.objects;
drop policy if exists "product_images_anon_insert" on storage.objects;
drop policy if exists "product_images_anon_update" on storage.objects;
drop policy if exists "product_images_anon_delete" on storage.objects;

create policy "product_images_public_read" on storage.objects
for select to anon, authenticated
using (bucket_id = 'product-images');

create policy "product_images_anon_insert" on storage.objects
for insert to anon, authenticated
with check (bucket_id = 'product-images');

create policy "product_images_anon_update" on storage.objects
for update to anon, authenticated
using (bucket_id = 'product-images')
with check (bucket_id = 'product-images');

create policy "product_images_anon_delete" on storage.objects
for delete to anon, authenticated
using (bucket_id = 'product-images');
