-- Exact production reward function copied from migration 20261214200000.
-- CI compares this definition with the migration to prevent test-fixture drift.
create or replace function public.bc_award_duel_rewards(
  p_room_id uuid,
  p_host_id uuid,
  p_guest_id uuid,
  p_winner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_room_id is null or p_host_id is null or p_guest_id is null
     or p_host_id = p_guest_id
     or (p_winner_id is not null and p_winner_id not in (p_host_id,p_guest_id)) then
    raise exception 'Invalid duel reward participants';
  end if;
  if not exists (
    select 1 from public.duel_rooms r
    where r.id=p_room_id and r.host_id=p_host_id and r.guest_id=p_guest_id
      and r.status='finished' and r.winner_id is not distinct from p_winner_id
  ) then
    raise exception 'Duel reward participants do not match the room';
  end if;

  perform p.id
  from public.profiles p
  where p.id in (p_host_id,p_guest_id)
  order by p.id
  for update;
  v_now:=clock_timestamp();

  with participants(user_id,xp_awarded) as (
    values
      (p_host_id,case when p_winner_id=p_host_id then 25 else 10 end),
      (p_guest_id,case when p_winner_id=p_guest_id then 25 else 10 end)
  ),
  eligible as (
    select x.user_id,x.xp_awarded
    from participants x
    where not exists (
      select 1
      from public.bc_user_sanctions s
      where s.user_id=x.user_id
        and s.kind='account_lock'
        and s.revoked_at is null
        and (s.expires_at is null or s.expires_at>v_now)
    )
  ),
  inserted_rewards as (
    insert into public.duel_rewards(room_id,user_id,xp_awarded)
    select p_room_id,e.user_id,e.xp_awarded
    from eligible e
    on conflict(room_id,user_id) do nothing
    returning user_id,xp_awarded
  )
  update public.profiles p
    set xp=least(2147483647::bigint,coalesce(p.xp,0)::bigint+r.xp_awarded)::integer
  from inserted_rewards r
  where p.id=r.user_id;
end;
$function$;

REVOKE ALL ON FUNCTION public.bc_award_duel_rewards(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
