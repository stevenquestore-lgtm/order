create table if not exists public.bc_winter_gift_network_events (
  event_id uuid primary key,
  visitor text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists bc_winter_gift_network_events_started_idx
  on public.bc_winter_gift_network_events(starts_at desc);
alter table public.bc_winter_gift_network_events enable row level security;
revoke all on public.bc_winter_gift_network_events from anon, authenticated;

-- Preserve the event currently in the singleton row before the next sync replaces it.
insert into public.bc_winter_gift_network_events(event_id,visitor,starts_at,ends_at)
select event_id,visitor,starts_at,ends_at
from public.bc_winter_gift_network_state
where singleton=true and event_id is not null and starts_at is not null and ends_at is not null
on conflict(event_id) do nothing;

do $migration$
declare
  v_definition text;
  v_old text;
  v_start integer;
  v_auth_start_relative integer;
  v_auth_start integer;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;

  v_old := $old$  v_amount bigint;$old$;
  if strpos(v_definition,v_old)=0 then
    raise exception 'Could not locate shared gift function variable declarations';
  end if;
  v_definition := replace(v_definition,v_old,$new$  v_amount bigint;
  v_pending_event_id uuid;
  v_pending_amount bigint;
  v_pending_title text;$new$);

  v_start := strpos(v_definition,'if v_action=''sync'' then');
  if v_start=0 then raise exception 'Could not locate shared gift sync branch'; end if;
  v_auth_start_relative := strpos(substring(v_definition from v_start),'if v_user is null then');
  if v_auth_start_relative=0 then raise exception 'Could not locate auth guard after shared gift sync'; end if;
  v_auth_start := v_start+v_auth_start_relative-1;

  v_definition :=
    substring(v_definition from 1 for v_start-1) ||
    $sync$if v_action='sync' then
    insert into public.bc_winter_gift_network_state(singleton)
      values(true) on conflict(singleton) do nothing;
    select * into v_state from public.bc_winter_gift_network_state
      where singleton=true for update;
    if v_state.next_drop_at<=clock_timestamp()
       and (v_state.ends_at is null or v_state.ends_at<=clock_timestamp()) then
      v_roll:=floor(random()*100)::integer;
      v_visitor:=case when v_roll<44 then 'santa' when v_roll<88 then 'maiden' else 'courier' end;
      update public.bc_winter_gift_network_state
      set event_id=extensions.gen_random_uuid(),
          visitor=v_visitor,
          starts_at=clock_timestamp(),
          ends_at=clock_timestamp()+interval '60 seconds',
          next_drop_at=clock_timestamp()+interval '90 seconds',
          updated_at=clock_timestamp()
      where singleton=true returning * into v_state;
    end if;

    if v_state.event_id is not null and v_state.starts_at is not null and v_state.ends_at is not null then
      insert into public.bc_winter_gift_network_events(event_id,visitor,starts_at,ends_at)
      values(v_state.event_id,v_state.visitor,v_state.starts_at,v_state.ends_at)
      on conflict(event_id) do nothing;
    end if;

    if v_user is not null then
      select c.request_id,c.bcoin_awarded,c.reward_title
        into v_pending_event_id,v_pending_amount,v_pending_title
      from public.bc_winter_wonder_claims c
      join public.bc_winter_gift_network_events e on e.event_id=c.request_id
      where c.user_id=v_user
        and c.bcoin_awarded>0
        and c.created_at>=clock_timestamp()-interval '24 hours'
        and not exists(
          select 1 from public.bc_winter_gift_casino_runs r
          where r.user_id=v_user and r.gift_event_id=c.request_id
        )
      order by c.created_at desc
      limit 1;
    end if;

    return jsonb_build_object(
      'serverTime',clock_timestamp(),
      'event',case when v_state.ends_at>clock_timestamp() then
        jsonb_build_object('id',v_state.event_id,'visitor',v_state.visitor,
          'startsAt',v_state.starts_at,'endsAt',v_state.ends_at)
        else null end,
      'nextDropAt',v_state.next_drop_at,
      'pendingCasino',case when v_pending_event_id is not null then
        jsonb_build_object('id',v_pending_event_id,'bcoin',v_pending_amount,'title',v_pending_title)
        else null end
    );
  end if;
  
  $sync$ ||
    substring(v_definition from v_auth_start);

  execute v_definition;
end
$migration$;
