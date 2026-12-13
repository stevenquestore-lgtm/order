-- BLOODCHAOS ONLINE: realtime 1v1 tank duel
-- Run once in Supabase Dashboard -> SQL Editor -> New query.
create table if not exists public.duel_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  winner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.duel_rooms enable row level security;

drop policy if exists "duel room participants can read" on public.duel_rooms;
create policy "duel room participants can read"
on public.duel_rooms for select to authenticated
using (auth.uid() = host_id or auth.uid() = guest_id);

drop policy if exists "players can create own duel room" on public.duel_rooms;
create policy "players can create own duel room"
on public.duel_rooms for insert to authenticated
with check (auth.uid() = host_id and guest_id is null and status = 'waiting');

drop policy if exists "duel participants can update room" on public.duel_rooms;
create policy "duel participants can update room"
on public.duel_rooms for update to authenticated
using (auth.uid() = host_id or auth.uid() = guest_id)
with check (auth.uid() = host_id or auth.uid() = guest_id);

grant select, insert, update on public.duel_rooms to authenticated;

create or replace function public.bc_join_duel(p_code text)
returns public.duel_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.duel_rooms;
begin
  if auth.uid() is null then
    raise exception 'Нужно войти в аккаунт.';
  end if;
  select * into v_room
  from public.duel_rooms
  where code = upper(trim(p_code))
  for update;
  if not found then
    raise exception 'Комната не найдена.';
  end if;
  if v_room.host_id = auth.uid() then
    raise exception 'Нельзя войти в собственную комнату.';
  end if;
  if v_room.status <> 'waiting' or v_room.guest_id is not null then
    raise exception 'Комната уже занята или бой завершён.';
  end if;
  update public.duel_rooms
  set guest_id = auth.uid(), status = 'playing'
  where id = v_room.id
  returning * into v_room;
  return v_room;
end;
$$;

revoke all on function public.bc_join_duel(text) from public;
grant execute on function public.bc_join_duel(text) to authenticated;
