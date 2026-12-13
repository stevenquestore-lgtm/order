-- BLOODCHAOS ONLINE — Supabase SQL setup
-- Run the whole script in Supabase Dashboard > SQL Editor > New query.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room_id text not null default 'general' check (room_id in ('general','squad','trade','recruit')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text not null,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_created_idx on public.chat_messages(room_id, created_at desc);
create table if not exists public.direct_messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists direct_messages_pair_created_idx on public.direct_messages(sender_id, recipient_id, created_at);
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create table if not exists public.user_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'new' check(status in ('new','reviewed','closed')),
  check (reporter_id <> reported_id)
);
create table if not exists public.xp_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check(amount between 1 and 100),
  created_at timestamptz not null default now()
);
create index if not exists xp_ledger_user_day_idx on public.xp_ledger(user_id,created_at);

create or replace function public.bc_create_profile()
returns trigger language plpgsql security definer set search_path=public as $$
declare raw_name text; clean_name text; candidate text;
begin
  raw_name := coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1), 'Commander');
  clean_name := regexp_replace(raw_name, '[^A-Za-zА-Яа-яЁё0-9_]', '', 'g');
  clean_name := left(clean_name, 14);
  if char_length(clean_name)<3 then clean_name := 'Tank'; end if;
  candidate := clean_name;
  while exists(select 1 from public.profiles where lower(username)=lower(candidate)) loop
    candidate := left(clean_name,14)||'_'||substr(replace(gen_random_uuid()::text,'-',''),1,4);
  end loop;
  insert into public.profiles(id,username) values(new.id,candidate) on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists bc_auth_user_created on auth.users;
create trigger bc_auth_user_created after insert on auth.users for each row execute procedure public.bc_create_profile();

create or replace function public.bc_add_xp(p_amount integer)
returns integer language plpgsql security definer set search_path=public as $$
declare uid uuid; accepted integer; total_today integer; current_total integer;
begin
  uid := auth.uid();
  if uid is null then raise exception 'Authentication required'; end if;
  accepted := greatest(0,least(coalesce(p_amount,0),100));
  select coalesce(sum(amount),0) into total_today from public.xp_ledger
    where user_id=uid and created_at >= date_trunc('day',now());
  accepted := least(accepted,greatest(0,100-total_today));
  if accepted>0 then
    insert into public.xp_ledger(user_id,amount) values(uid,accepted);
    update public.profiles set xp=xp+accepted where id=uid returning xp into current_total;
  else
    select xp into current_total from public.profiles where id=uid;
  end if;
  return coalesce(current_total,0);
end $$;

alter table public.profiles enable row level security;
alter table public.chat_messages enable row level security;
alter table public.direct_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;
alter table public.xp_ledger enable row level security;

drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated" on public.profiles for select to authenticated using (true);
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id and xp >= 0);
drop policy if exists "authenticated read general chat" on public.chat_messages;
create policy "authenticated read general chat" on public.chat_messages for select to authenticated using (room_id in ('general','squad','trade','recruit'));
drop policy if exists "authenticated send general chat" on public.chat_messages;
create policy "authenticated send general chat" on public.chat_messages for insert to authenticated with check (auth.uid()=user_id and room_id in ('general','squad','trade','recruit') and char_length(content) between 1 and 1000 and username=(select p.username from public.profiles p where p.id=auth.uid()));
drop policy if exists "participants read direct messages" on public.direct_messages;
create policy "participants read direct messages" on public.direct_messages for select to authenticated using ((auth.uid()=sender_id or auth.uid()=recipient_id) and not exists(select 1 from public.user_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=case when auth.uid()=sender_id then recipient_id else sender_id end) or (b.blocker_id=case when auth.uid()=sender_id then recipient_id else sender_id end and b.blocked_id=auth.uid())));
drop policy if exists "send direct messages" on public.direct_messages;
create policy "send direct messages" on public.direct_messages for insert to authenticated with check (auth.uid()=sender_id and not exists(select 1 from public.user_blocks b where (b.blocker_id=sender_id and b.blocked_id=recipient_id) or (b.blocker_id=recipient_id and b.blocked_id=sender_id)));
drop policy if exists "users read own blocks" on public.user_blocks;
create policy "users read own blocks" on public.user_blocks for select to authenticated using (auth.uid()=blocker_id);
drop policy if exists "users create own blocks" on public.user_blocks;
create policy "users create own blocks" on public.user_blocks for insert to authenticated with check (auth.uid()=blocker_id and blocker_id<>blocked_id);
drop policy if exists "users submit reports" on public.user_reports;
create policy "users submit reports" on public.user_reports for insert to authenticated with check (auth.uid()=reporter_id and reporter_id<>reported_id);
drop policy if exists "users read own reports" on public.user_reports;
create policy "users read own reports" on public.user_reports for select to authenticated using (auth.uid()=reporter_id);
drop policy if exists "users read own xp ledger" on public.xp_ledger;
create policy "users read own xp ledger" on public.xp_ledger for select to authenticated using (auth.uid()=user_id);

revoke all on public.xp_ledger from anon, authenticated;
grant select on public.profiles,public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports to authenticated;
grant insert on public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports to authenticated;
grant update(username) on public.profiles to authenticated;
grant execute on function public.bc_add_xp(integer) to authenticated;
grant usage,select on sequence public.chat_messages_id_seq,public.direct_messages_id_seq,public.user_reports_id_seq to authenticated;

-- Enable realtime updates for chat and private messages.
do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.direct_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
