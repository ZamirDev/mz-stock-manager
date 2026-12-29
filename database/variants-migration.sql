-- Run in Supabase SQL Editor (project apohhgoopkizrvrzzymv)
-- Safe to rerun. Enables per-colour / per-size / per-price product variants.

alter table public.stock_products add column if not exists variants jsonb default '[]'::jsonb;
alter table public.products add column if not exists variants jsonb default '[]'::jsonb;

grant select, insert, update, delete on public.stock_products to anon, authenticated;
grant select, insert, update, delete on public.products to anon, authenticated;
