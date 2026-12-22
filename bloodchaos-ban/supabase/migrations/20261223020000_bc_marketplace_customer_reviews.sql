create table if not exists public.bc_market_reviews (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Командир',
  body text not null check (char_length(btrim(body)) between 3 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bc_market_reviews_one_per_account unique (author_id)
);
create index if not exists bc_market_reviews_created_idx
  on public.bc_market_reviews (created_at desc);
alter table public.bc_market_reviews enable row level security;
grant select on public.bc_market_reviews to anon, authenticated;
grant insert, update on public.bc_market_reviews to authenticated;
drop policy if exists "BC market reviews are public" on public.bc_market_reviews;
create policy "BC market reviews are public"
  on public.bc_market_reviews for select to anon, authenticated
  using (true);
drop policy if exists "BC market users can create own review" on public.bc_market_reviews;
create policy "BC market users can create own review"
  on public.bc_market_reviews for insert to authenticated
  with check (author_id = (select auth.uid()));
drop policy if exists "BC market users can update own review" on public.bc_market_reviews;
create policy "BC market users can update own review"
  on public.bc_market_reviews for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create or replace function public.bc_market_set_review_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    new.created_at := now();
  else
    new.author_id := old.author_id;
    new.created_at := old.created_at;
  end if;
  select p.username into new.author_name
  from public.profiles p
  where p.id = new.author_id;
  if new.author_name is null or btrim(new.author_name) = '' then
    new.author_name := 'Командир';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.bc_market_set_review_author() from public, anon, authenticated;
drop trigger if exists bc_market_reviews_author_guard on public.bc_market_reviews;
create trigger bc_market_reviews_author_guard
  before insert or update on public.bc_market_reviews
  for each row execute function public.bc_market_set_review_author();
