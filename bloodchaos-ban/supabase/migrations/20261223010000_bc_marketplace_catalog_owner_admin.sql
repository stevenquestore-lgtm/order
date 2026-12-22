create table if not exists public.bc_market_products (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 100),
  category text not null default 'other' check (char_length(btrim(category)) between 2 and 40),
  description text not null default '' check (char_length(description) <= 3000),
  price numeric(12,2) not null check (price >= 0),
  currency text not null default 'EUR' check (currency in ('EUR','RUB','USD')),
  image_url text,
  image_path text,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bc_market_products_public_sort_idx
  on public.bc_market_products (is_active, is_featured desc, sort_order, created_at desc);
alter table public.bc_market_products enable row level security;
grant select on public.bc_market_products to anon, authenticated;
grant insert, update, delete on public.bc_market_products to authenticated;
drop policy if exists "BC market products visible to public and owner" on public.bc_market_products;
create policy "BC market products visible to everyone"
  on public.bc_market_products for select to anon
  using (is_active);
create policy "BC market owner can read all products"
  on public.bc_market_products for select to authenticated
  using (is_active or (select public.bc_current_admin_role()) = 'owner');
drop policy if exists "BC market owner can create products" on public.bc_market_products;
create policy "BC market owner can create products"
  on public.bc_market_products for insert to authenticated
  with check ((select public.bc_current_admin_role()) = 'owner' and created_by = (select auth.uid()));
drop policy if exists "BC market owner can update products" on public.bc_market_products;
create policy "BC market owner can update products"
  on public.bc_market_products for update to authenticated
  using ((select public.bc_current_admin_role()) = 'owner')
  with check ((select public.bc_current_admin_role()) = 'owner' and created_by = (select auth.uid()));
drop policy if exists "BC market owner can delete products" on public.bc_market_products;
create policy "BC market owner can delete products"
  on public.bc_market_products for delete to authenticated
  using ((select public.bc_current_admin_role()) = 'owner');
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bc-market-images', 'bc-market-images', true, 8388608, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public=true, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "BC market owner uploads product images" on storage.objects;
create policy "BC market owner uploads product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'bc-market-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.bc_current_admin_role()) = 'owner'
  );
drop policy if exists "BC market owner deletes product images" on storage.objects;
create policy "BC market owner deletes product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'bc-market-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.bc_current_admin_role()) = 'owner'
  );
