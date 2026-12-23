-- BLOODCHAOS New Year 2027 giveaway.
-- Real registrations only. The visual counter has a clearly disclosed starting baseline of 75;
-- no synthetic user rows or fabricated names are inserted.
create table if not exists public.bc_new_year_contest_meta (
  id boolean primary key default true check (id),
  starts_at timestamptz not null default clock_timestamp(),
  ends_at timestamptz not null default '2027-01-01 00:00:00+03'::timestamptz,
  finalized_at timestamptz,
  check (ends_at > starts_at)
);

insert into public.bc_new_year_contest_meta(id)
values (true)
on conflict (id) do nothing;

create table if not exists public.bc_new_year_contest_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  unique (user_id)
);
create index if not exists bc_new_year_contest_entries_created_idx
  on public.bc_new_year_contest_entries(created_at, id);

create table if not exists public.bc_new_year_contest_winners (
  id bigint generated always as identity primary key,
  entry_id bigint not null unique references public.bc_new_year_contest_entries(id) on delete cascade,
  place smallint not null unique check (place between 1 and 5),
  selected_at timestamptz not null default clock_timestamp()
);

alter table public.bc_new_year_contest_meta enable row level security;
alter table public.bc_new_year_contest_entries enable row level security;
alter table public.bc_new_year_contest_winners enable row level security;
revoke all on public.bc_new_year_contest_meta from public, anon, authenticated;
revoke all on public.bc_new_year_contest_entries from public, anon, authenticated;
revoke all on public.bc_new_year_contest_winners from public, anon, authenticated;

create or replace function public.bc_new_year_contest_action(p_action text default 'load')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action, 'load'));
  v_meta public.bc_new_year_contest_meta%rowtype;
  v_entry_id bigint;
  v_inserted integer := 0;
  v_registered bigint := 0;
  v_joined boolean := false;
  v_entries jsonb := '[]'::jsonb;
  v_winners jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'Войди или зарегистрируйся, чтобы участвовать в конкурсе.' using errcode = '42501';
  end if;
  if v_action not in ('load', 'join') then
    raise exception 'Неизвестное действие конкурса.';
  end if;

  select * into v_meta
  from public.bc_new_year_contest_meta
  where id = true;

  if not found then
    raise exception 'Настройки конкурса не найдены.';
  end if;

  -- Lock the single contest row only for joins and deadline finalization. Ordinary
  -- participant-list reads remain concurrent instead of queuing behind each other.
  if v_action = 'join' or (clock_timestamp() >= v_meta.ends_at and v_meta.finalized_at is null) then
    select * into v_meta
    from public.bc_new_year_contest_meta
    where id = true
    for update;
  end if;

  -- The draw is finalized once, on the first server request at/after the Moscow deadline.
  -- If the app is open, the client requests this action at the deadline; if it was closed,
  -- the first subsequent visit completes the same one-time server-side draw.
  if clock_timestamp() >= v_meta.ends_at and v_meta.finalized_at is null then
    insert into public.bc_new_year_contest_winners(entry_id, place)
    select ranked.id, ranked.place::smallint
    from (
      select e.id, row_number() over (order by random()) as place
      from public.bc_new_year_contest_entries e
    ) ranked
    where ranked.place <= 5
    on conflict do nothing;

    update public.bc_new_year_contest_meta
      set finalized_at = clock_timestamp()
      where id = true
      returning * into v_meta;
  end if;

  if v_action = 'join' then
    if clock_timestamp() >= v_meta.ends_at then
      raise exception 'Регистрация на конкурс уже завершена.';
    end if;
    insert into public.bc_new_year_contest_entries(user_id)
      values (v_user)
      on conflict (user_id) do nothing
      returning id into v_entry_id;
    get diagnostics v_inserted = row_count;
    v_joined := exists (
      select 1 from public.bc_new_year_contest_entries e where e.user_id = v_user
    );
  else
    v_joined := exists (
      select 1 from public.bc_new_year_contest_entries e where e.user_id = v_user
    );
  end if;

  select count(*) into v_registered from public.bc_new_year_contest_entries;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'username', coalesce(p.username, 'Командир'),
      'joinedAt', e.created_at
    ) order by e.created_at, e.id
  ), '[]'::jsonb)
  into v_entries
  from public.bc_new_year_contest_entries e
  left join public.profiles p on p.id = e.user_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'place', w.place,
      'username', coalesce(p.username, 'Командир')
    ) order by w.place
  ), '[]'::jsonb)
  into v_winners
  from public.bc_new_year_contest_winners w
  join public.bc_new_year_contest_entries e on e.id = w.entry_id
  left join public.profiles p on p.id = e.user_id;

  return jsonb_build_object(
    'ok', true,
    'joined', v_joined,
    'newlyJoined', v_inserted = 1,
    'registeredCount', v_registered,
    'displayCount', 75 + v_registered,
    'startingIndicator', 75,
    'startsAt', v_meta.starts_at,
    'endsAt', v_meta.ends_at,
    'finalized', v_meta.finalized_at is not null,
    'finalizedAt', v_meta.finalized_at,
    'entries', v_entries,
    'winners', v_winners
  );
end;
$$;

revoke all on function public.bc_new_year_contest_action(text) from public, anon;
grant execute on function public.bc_new_year_contest_action(text) to authenticated;
