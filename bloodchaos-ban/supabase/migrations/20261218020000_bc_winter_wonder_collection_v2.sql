-- WINTER WONDER 2.1: server-clock event calendar and collectible box album.
create table if not exists public.bc_winter_wonder_box_claims (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  gift_request_id uuid not null,
  box_code text not null check (box_code in (
    'frost_starter','snowflake','santa','snow_maiden','night_courier',
    'golden','aurora','blizzard','crystal','heart_of_winter'
  )),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,gift_request_id)
);
alter table public.bc_winter_wonder_box_claims enable row level security;
revoke all on public.bc_winter_wonder_box_claims from public,anon,authenticated;

create or replace function public.bc_winter_wonder_collection_action(
  p_action text default 'load',
  p_gift_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action,'load'));
  v_claim public.bc_winter_wonder_box_claims%rowtype;
  v_roll bigint;
  v_code text;
  v_boxes jsonb;
  v_events jsonb;
  v_now timestamptz := clock_timestamp();
  v_utc_hour timestamptz := date_trunc('hour',clock_timestamp() at time zone 'utc') at time zone 'utc';
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть коллекцию.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if exists (select 1 from public.bc_user_sanctions s where s.user_id=v_user and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now)) then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;

  if v_action='load' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'code',q.box_code,'name',q.box_name,'createdAt',q.created_at
    ) order by q.box_code),'[]'::jsonb)
    into v_boxes
    from (
      select distinct on (b.box_code) b.box_code,
        case b.box_code
          when 'frost_starter' then 'Стартовая изморозь'
          when 'snowflake' then 'Снежинка'
          when 'santa' then 'Подарок Деда Мороза'
          when 'snow_maiden' then 'Шкатулка Снегурочки'
          when 'night_courier' then 'Ночная посылка'
          when 'golden' then 'Золотая коробка'
          when 'aurora' then 'Северное сияние'
          when 'blizzard' then 'Снежная буря'
          when 'crystal' then 'Кристальная'
          else 'Сердце зимы'
        end as box_name,b.created_at
      from public.bc_winter_wonder_box_claims b
      where b.user_id=v_user
      order by b.box_code,b.created_at
    ) q;

    select coalesce(jsonb_agg(jsonb_build_object(
      'code',e.code,'title',e.title,'startsAt',e.starts_at,'endsAt',e.ends_at,
      'active',(v_now>=e.starts_at and v_now<e.ends_at)
    ) order by e.starts_at),'[]'::jsonb)
    into v_events
    from (
      select * from (
      select 'golden_minute'::text code,'ЗОЛОТАЯ МИНУТА'::text title,
        v_utc_hour+(g.n||' hours')::interval as starts_at,
        v_utc_hour+(g.n||' hours')::interval+interval '1 minute' as ends_at
      from generate_series(0,23) g(n)
      union all
      select 'snowstorm','СНЕЖНАЯ БУРЯ',
        v_utc_hour+(g.n||' hours')::interval+interval '15 minutes',
        v_utc_hour+(g.n||' hours')::interval+interval '20 minutes'
      from generate_series(0,23) g(n)
      union all
      select 'gift_storm','ШТОРМ ПОДАРКОВ',
        v_utc_hour+(g.n||' hours')::interval+interval '30 minutes',
        v_utc_hour+(g.n||' hours')::interval+interval '35 minutes'
      from generate_series(0,23) g(n)
      union all
      select 'secret_gift','СЕКРЕТНЫЙ ПОДАРОК',
        (date_trunc('day',v_now at time zone 'utc') + (g.n||' days')::interval + interval '23 hours 55 minutes') at time zone 'utc',
        (date_trunc('day',v_now at time zone 'utc') + (g.n||' days')::interval + interval '1 day') at time zone 'utc'
      from generate_series(0,1) g(n)
      ) schedule_rows
      where ends_at>v_now
      order by starts_at
      limit 12
    ) e;

    return jsonb_build_object('serverTime',v_now,'boxes',v_boxes,
      'uniqueBoxes',(select count(distinct box_code) from public.bc_winter_wonder_box_claims where user_id=v_user),
      'events',v_events);
  end if;

  if v_action<>'claim_box' then raise exception 'Неизвестное действие коллекции.'; end if;
  if p_gift_request_id is null then raise exception 'Не указан подарок, из которого выпала коробка.'; end if;
  if not exists(select 1 from public.bc_winter_wonder_claims c where c.user_id=v_user and c.request_id=p_gift_request_id) then
    raise exception 'Сначала открой подтверждённый сервером подарок.' using errcode='42501';
  end if;

  select * into v_claim from public.bc_winter_wonder_box_claims
    where user_id=v_user and gift_request_id=p_gift_request_id;
  if found then
    return jsonb_build_object('claimed',true,'replayed',true,'boxCode',v_claim.box_code);
  end if;

  v_roll := floor((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)::numeric*10/4294967296)::bigint+1;
  v_code := (array['frost_starter','snowflake','santa','snow_maiden','night_courier','golden','aurora','blizzard','crystal','heart_of_winter'])[v_roll::integer];
  insert into public.bc_winter_wonder_box_claims(user_id,gift_request_id,box_code)
    values(v_user,p_gift_request_id,v_code)
    on conflict(user_id,gift_request_id) do nothing
    returning * into v_claim;
  if v_claim.id is null then
    select * into v_claim from public.bc_winter_wonder_box_claims
      where user_id=v_user and gift_request_id=p_gift_request_id;
  end if;
  return jsonb_build_object('claimed',true,'replayed',false,'boxCode',v_claim.box_code);
end;
$$;
revoke all on function public.bc_winter_wonder_collection_action(text,uuid) from public,anon;
grant execute on function public.bc_winter_wonder_collection_action(text,uuid) to authenticated;
