-- Run this in the STOCK MANAGER Supabase project (aropmokjqnzfxhdzjadq)
-- Adds fields needed to sync products to the MZ website catalog.

alter table public.products add column if not exists category text;
alter table public.products add column if not exists mrp numeric;
alter table public.products add column if not exists description text;
alter table public.products add column if not exists image_url text;
alter table public.products add column if not exists image_urls text[] default '{}';
alter table public.products add column if not exists sizes text[] default '{}';
alter table public.products add column if not exists colors text[] default '{}';
alter table public.products add column if not exists show_on_website boolean default false;
alter table public.products add column if not exists website_product_id text;
