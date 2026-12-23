create table if not exists public.bc_market_admin_reviews (
  id uuid primary key default gen_random_uuid(),
  author_name text not null check (char_length(btrim(author_name)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 3 and 500),
  created_at timestamptz not null default now()
);
create index if not exists bc_market_admin_reviews_created_idx
  on public.bc_market_admin_reviews (created_at asc, id asc);
alter table public.bc_market_admin_reviews enable row level security;
grant select on public.bc_market_admin_reviews to anon, authenticated;
revoke insert, update, delete on public.bc_market_admin_reviews from anon, authenticated;
drop policy if exists "BC market admin reviews are public" on public.bc_market_admin_reviews;
create policy "BC market admin reviews are public"
  on public.bc_market_admin_reviews for select to anon, authenticated
  using (true);

create or replace function public.bc_market_add_admin_review(
  p_author_name text,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if public.bc_current_admin_role() is distinct from 'owner' then
    raise insufficient_privilege using message = 'Owner access required';
  end if;
  if p_author_name is null or char_length(btrim(p_author_name)) not between 1 and 60 then
    raise check_violation using message = 'Review name must contain 1 to 60 characters';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 3 and 500 then
    raise check_violation using message = 'Review text must contain 3 to 500 characters';
  end if;
  insert into public.bc_market_admin_reviews(author_name, body)
  values (btrim(p_author_name), btrim(p_body))
  returning id into v_id;
  return v_id;
end;
$function$;
revoke all on function public.bc_market_add_admin_review(text, text) from public, anon, authenticated;
grant execute on function public.bc_market_add_admin_review(text, text) to authenticated;
