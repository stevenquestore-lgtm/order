drop policy if exists "BC market products visible to public and owner" on public.bc_market_products;
drop policy if exists "BC market products visible to everyone" on public.bc_market_products;
drop policy if exists "BC market owner can read all products" on public.bc_market_products;
create policy "BC market products visible to everyone"
  on public.bc_market_products for select to anon
  using (is_active);
create policy "BC market owner can read all products"
  on public.bc_market_products for select to authenticated
  using (is_active or (select public.bc_current_admin_role()) = 'owner');
