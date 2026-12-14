-- BLOODCHAOS security update 3: harden authoritative duel simulation.
-- Strict per-player sequences, safe retries, bounded turret rotation,
-- server-owned map collision, room abuse limits and reconnect/idle handling.

-- Remove client object-creation rights before installing SECURITY DEFINER RPCs.
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
do $
begin
  if exists(select 1 from pg_namespace where nspname='extensions') then
    execute 'revoke create on schema extensions from public, anon, authenticated';
  end if;
end;
$;

create or replace function public.bc_duel_next_position(
  p_x double precision,
  p_y double precision,
  p_move_x double precision,
  p_move_y double precision,
  p_dt double precision
)
returns jsonb
language plpgsql
immutable
set search_path = pg_temp
as $$
declare
  v_x double precision := greatest(24,least(696,p_x + p_move_x * 82 * p_dt));
  v_y double precision := greatest(24,least(396,p_y + p_move_y * 82 * p_dt));
  v_old_x double precision := greatest(24,least(696,p_x));
  v_old_y double precision := greatest(24,least(396,p_y));
  v_obstacle jsonb;
  v_ox double precision;
  v_oy double precision;
  v_ow double precision;
  v_oh double precision;
begin
  -- Obstacles match the five blocks rendered by duelDraw(). Tanks are
  -- 40x30, so collision tests expand each obstacle by half tank dimensions.
  for v_obstacle in
    select value from jsonb_array_elements(
      '[{"x":245,"y":90,"w":70,"h":50},
        {"x":400,"y":270,"w":85,"h":55},
        {"x":315,"y":185,"w":48,"h":42},
        {"x":90,"y":300,"w":55,"h":45},
        {"x":570,"y":85,"w":60,"h":40}]'::jsonb
    )
  loop
    v_ox := (v_obstacle->>'x')::double precision;
    v_oy := (v_obstacle->>'y')::double precision;
    v_ow := (v_obstacle->>'w')::double precision;
    v_oh := (v_obstacle->>'h')::double precision;

    if v_x + 20 > v_ox and v_x - 20 < v_ox + v_ow
       and v_old_y + 15 > v_oy and v_old_y - 15 < v_oy + v_oh then
      v_x := v_old_x;
    end if;

    if v_x + 20 > v_ox and v_x - 20 < v_ox + v_ow
       and v_y + 15 > v_oy and v_y - 15 < v_oy + v_oh then
      v_y := v_old_y;
    end if;
  end loop;

  return jsonb_build_object('x',v_x,'y',v_y);
end;
$$;

create or replace function public.bc_duel_segment_hits_obstacle(
  p_x1 double precision,
  p_y1 double precision,
  p_x2 double precision,
  p_y2 double precision
)
returns boolean
language plpgsql
immutable
set search_path = pg_temp
as $$
declare
  v_steps integer := greatest(1,ceil(sqrt(power(p_x2-p_x1,2)+power(p_y2-p_y1,2))/2)::integer);
  v_i integer;
  v_t double precision;
  v_x double precision;
  v_y double precision;
  v_obstacle jsonb;
  v_ox double precision;
  v_oy double precision;
  v_ow double precision;
  v_oh double precision;
begin
  for v_i in 0..v_steps loop
    v_t := v_i::double precision / v_steps;
    v_x := p_x1 + (p_x2-p_x1)*v_t;
    v_y := p_y1 + (p_y2-p_y1)*v_t;
    if v_x <= 0 or v_x >= 720 or v_y <= 0 or v_y >= 420 then
      return true;
    end if;
    for v_obstacle in
      select value from jsonb_array_elements(
        '[{"x":245,"y":90,"w":70,"h":50},
          {"x":400,"y":270,"w":85,"h":55},
          {"x":315,"y":185,"w":48,"h":42},
          {"x":90,"y":300,"w":55,"h":45},
          {"x":570,"y":85,"w":60,"h":40}]'::jsonb
      )
    loop
      v_ox := (v_obstacle->>'x')::double precision;
      v_oy := (v_obstacle->>'y')::double precision;
      v_ow := (v_obstacle->>'w')::double precision;
      v_oh := (v_obstacle->>'h')::double precision;
      if v_x >= v_ox-4 and v_x <= v_ox+v_ow+4
         and v_y >= v_oy-4 and v_y <= v_oy+v_oh+4 then
        return true;
      end if;
    end loop;
  end loop;
  return false;
end;
$$;

revoke all on function public.bc_duel_next_position(double precision,double precision,double precision,double precision,double precision) from public, anon, authenticated;
revoke all on function public.bc_duel_segment_hits_obstacle(double precision,double precision,double precision,double precision) from public, anon, authenticated;

-- Strict sequence validation and stale-event protection require a server start timestamp.
alter table public.duel_authority add column if not exists started_at timestamptz not null default clock_timestamp();

create or replace function public.bc_duel_submit_input(
  p_room_id uuid,
  p_seq bigint,
  p_move_x integer,
  p_move_y integer,
  p_aim double precision,
  p_fire boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_auth public.duel_authority;
  v_now timestamptz := clock_timestamp();
  v_side text;
  v_seq bigint;
  v_input_at timestamptz;
  v_opponent_input_at timestamptz;
  v_last_shot timestamptz;
  v_dt double precision;
  v_player_dt double precision;
  v_move_x double precision;
  v_move_y double precision;
  v_norm double precision;
  v_old_angle double precision;
  v_angle double precision;
  v_angle_delta double precision;
  v_turn_limit double precision;
  v_pos jsonb;
  v_host jsonb;
  v_guest jsonb;
  v_bullets jsonb;
  v_new_bullets jsonb := '[]'::jsonb;
  v_bullet jsonb;
  v_owner text;
  v_x double precision;
  v_y double precision;
  v_old_bx double precision;
  v_old_by double precision;
  v_vx double precision;
  v_vy double precision;
  v_life double precision;
  v_target_x double precision;
  v_target_y double precision;
  v_seg_x double precision;
  v_seg_y double precision;
  v_seg_len2 double precision;
  v_project double precision;
  v_closest_x double precision;
  v_closest_y double precision;
  v_hit boolean;
  v_host_hp integer;
  v_guest_hp integer;
  v_winner uuid;
  v_status text := 'playing';
  v_locked_profiles integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_room_id is null or p_seq is null or p_seq <= 0 then raise exception 'Invalid duel input sequence'; end if;
  if p_move_x is null or p_move_y is null or p_move_x not in (-1,0,1) or p_move_y not in (-1,0,1) then raise exception 'Invalid movement input'; end if;
  if p_aim is null or p_aim::text = 'NaN' or p_aim < -pi() or p_aim > pi() then raise exception 'Invalid aim angle'; end if;

  -- Serialize all state changes and rewards for this room.
  select * into v_room from public.duel_rooms where id=p_room_id for update;
  if not found then raise exception 'Duel room not found'; end if;
  if v_user=v_room.host_id then v_side:='host';
  elsif v_user=v_room.guest_id then v_side:='guest';
  else raise exception 'Not a participant in this duel'; end if;

  if v_room.status='cancelled' then
    select * into v_auth from public.duel_authority where room_id=p_room_id;
    if not found then raise exception 'Cancelled duel state is missing'; end if;
    return jsonb_build_object('state',v_auth.state,'status','cancelled','winner_id',null,
      'next_seq',case when v_side='host' then v_auth.host_seq+1 else v_auth.guest_seq+1 end,
      'updated_at',v_auth.updated_at);
  end if;
  if v_room.status='finished' then
    select * into v_auth from public.duel_authority where room_id=p_room_id;
    if not found then raise exception 'Finished duel state is missing'; end if;
    return jsonb_build_object('state',v_auth.state,'status','finished','winner_id',v_room.winner_id,
      'next_seq',case when v_side='host' then v_auth.host_seq+1 else v_auth.guest_seq+1 end,
      'updated_at',v_auth.updated_at);
  end if;
  if v_room.status<>'playing' or v_room.guest_id is null then raise exception 'Duel is not ready'; end if;
  -- Lock both participants in deterministic order so sanction changes and reward issuance cannot race an input.
  perform p.id from public.profiles p
  where p.id in (v_room.host_id,v_room.guest_id)
  order by p.id
  for update;
  get diagnostics v_locked_profiles = row_count;
  if v_locked_profiles<>2 then raise exception 'Duel participant profile missing'; end if;
  v_now:=clock_timestamp();
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;

  insert into public.duel_authority(room_id,state)
  values(p_room_id,jsonb_build_object(
    'host',jsonb_build_object('x',115,'y',210,'a',0,'hp',100,'score',0),
    'guest',jsonb_build_object('x',605,'y',210,'a',pi(),'hp',100,'score',0),
    'bullets','[]'::jsonb
  )) on conflict(room_id) do nothing;

  select * into v_auth from public.duel_authority where room_id=p_room_id for update;
  if v_auth.status<>'playing' then
    return jsonb_build_object('state',v_auth.state,'status',v_auth.status,'winner_id',v_auth.winner_id,
      'next_seq',case when v_side='host' then v_auth.host_seq+1 else v_auth.guest_seq+1 end,
      'updated_at',v_auth.updated_at);
  end if;

  if v_side='host' then
    v_seq:=v_auth.host_seq; v_input_at:=v_auth.host_input_at; v_last_shot:=v_auth.host_last_shot;
  else
    v_seq:=v_auth.guest_seq; v_input_at:=v_auth.guest_input_at; v_last_shot:=v_auth.guest_last_shot;
  end if;

  -- Rate-limit new inputs and idempotent retries alike, so replayed
  -- requests cannot be used to hammer the room row or read snapshots.
  if v_input_at is not null and v_now-v_input_at<interval '45 milliseconds' then
    raise exception 'Duel input rate limit exceeded';
  end if;

  -- A retry of an already accepted sequence is read-only and idempotent.
  -- Skipped sequence numbers are rejected, preventing a client from jumping
  -- to a huge bigint and permanently freezing its own input stream.
  if p_seq<=v_seq then
    return jsonb_build_object('state',v_auth.state,'status',v_auth.status,'winner_id',v_auth.winner_id,
      'next_seq',v_seq+1,'updated_at',v_auth.updated_at);
  end if;
  if p_seq<>v_seq+1 then raise exception 'Duel input sequence gap'; end if;

  -- If the opponent has stopped sending even idle inputs for two minutes,
  -- the active participant receives a server-confirmed forfeit win.
  v_opponent_input_at:=case when v_side='host' then v_auth.guest_input_at else v_auth.host_input_at end;
  if (v_opponent_input_at is null and v_now-v_auth.started_at>interval '120 seconds')
     or (v_opponent_input_at is not null and v_now-v_opponent_input_at>interval '120 seconds') then
    v_winner:=v_user;
    update public.duel_rooms set status='finished',winner_id=v_winner where id=p_room_id;
    perform public.bc_award_duel_rewards(p_room_id,v_room.host_id,v_room.guest_id,v_winner);

    update public.duel_authority set
      status='finished',winner_id=v_winner,
      host_seq=case when v_side='host' then p_seq else host_seq end,
      guest_seq=case when v_side='guest' then p_seq else guest_seq end,
      host_input_at=case when v_side='host' then v_now else host_input_at end,
      guest_input_at=case when v_side='guest' then v_now else guest_input_at end,
      last_tick_at=v_now,updated_at=v_now
    where room_id=p_room_id;
    return jsonb_build_object('state',v_auth.state,'status','finished','winner_id',v_winner,
      'next_seq',p_seq+1,'updated_at',v_now);
  end if;

  v_dt:=greatest(0,least(0.15,extract(epoch from(v_now-v_auth.last_tick_at))));
  v_player_dt:=greatest(0,least(0.15,extract(epoch from(v_now-coalesce(v_input_at,v_now-interval '100 milliseconds')))));
  v_move_x:=p_move_x; v_move_y:=p_move_y;
  v_norm:=sqrt(v_move_x*v_move_x+v_move_y*v_move_y);
  if v_norm>0 then v_move_x:=v_move_x/v_norm; v_move_y:=v_move_y/v_norm; end if;

  v_host:=v_auth.state->'host';
  v_guest:=v_auth.state->'guest';
  v_bullets:=coalesce(v_auth.state->'bullets','[]'::jsonb);

  -- Move only the submitting tank. Obstacles and the opponent are resolved
  -- server-side; clients cannot teleport through blocks or overlap tanks.
  if v_side='host' then
    v_old_angle:=(v_host->>'a')::double precision;
    v_pos:=public.bc_duel_next_position((v_host->>'x')::double precision,(v_host->>'y')::double precision,v_move_x,v_move_y,v_player_dt);
    if sqrt(power((v_pos->>'x')::double precision-(v_guest->>'x')::double precision,2)+
            power((v_pos->>'y')::double precision-(v_guest->>'y')::double precision,2))<40 then
      v_pos:=jsonb_build_object('x',v_host->>'x','y',v_host->>'y');
    end if;
    v_host:=jsonb_set(v_host,'{x}',to_jsonb((v_pos->>'x')::double precision),true);
    v_host:=jsonb_set(v_host,'{y}',to_jsonb((v_pos->>'y')::double precision),true);
  else
    v_old_angle:=(v_guest->>'a')::double precision;
    v_pos:=public.bc_duel_next_position((v_guest->>'x')::double precision,(v_guest->>'y')::double precision,v_move_x,v_move_y,v_player_dt);
    if sqrt(power((v_pos->>'x')::double precision-(v_host->>'x')::double precision,2)+
            power((v_pos->>'y')::double precision-(v_host->>'y')::double precision,2))<40 then
      v_pos:=jsonb_build_object('x',v_guest->>'x','y',v_guest->>'y');
    end if;
    v_guest:=jsonb_set(v_guest,'{x}',to_jsonb((v_pos->>'x')::double precision),true);
    v_guest:=jsonb_set(v_guest,'{y}',to_jsonb((v_pos->>'y')::double precision),true);
  end if;

  -- Limit turret rotation speed to a plausible server-side rate.
  v_angle_delta:=atan2(sin(p_aim-v_old_angle),cos(p_aim-v_old_angle));
  v_turn_limit:=5.0*v_player_dt;
  v_angle:=atan2(sin(v_old_angle+greatest(-v_turn_limit,least(v_turn_limit,v_angle_delta))),
                 cos(v_old_angle+greatest(-v_turn_limit,least(v_turn_limit,v_angle_delta))));
  if v_side='host' then v_host:=jsonb_set(v_host,'{a}',to_jsonb(v_angle),true);
  else v_guest:=jsonb_set(v_guest,'{a}',to_jsonb(v_angle),true); end if;

  -- Advance server-owned projectiles. Segment checks avoid tunnelling through
  -- narrow obstacles or targets during a delayed frame.
  for v_bullet in select value from jsonb_array_elements(v_bullets)
  loop
    v_owner:=v_bullet->>'owner';
    v_old_bx:=(v_bullet->>'x')::double precision;
    v_old_by:=(v_bullet->>'y')::double precision;
    v_vx:=(v_bullet->>'vx')::double precision;
    v_vy:=(v_bullet->>'vy')::double precision;
    v_x:=v_old_bx+v_vx*v_dt;
    v_y:=v_old_by+v_vy*v_dt;
    v_life:=(v_bullet->>'life')::double precision-v_dt;
    if v_owner='host' then v_target_x:=(v_guest->>'x')::double precision; v_target_y:=(v_guest->>'y')::double precision;
    elsif v_owner='guest' then v_target_x:=(v_host->>'x')::double precision; v_target_y:=(v_host->>'y')::double precision;
    else continue; end if;

    v_hit:=false;
    if v_life>0 and not public.bc_duel_segment_hits_obstacle(v_old_bx,v_old_by,v_x,v_y) then
      v_seg_x:=v_x-v_old_bx; v_seg_y:=v_y-v_old_by;
      v_seg_len2:=v_seg_x*v_seg_x+v_seg_y*v_seg_y;
      if v_seg_len2>0 then
        v_project:=greatest(0,least(1,((v_target_x-v_old_bx)*v_seg_x+(v_target_y-v_old_by)*v_seg_y)/v_seg_len2));
        v_closest_x:=v_old_bx+v_project*v_seg_x;
        v_closest_y:=v_old_by+v_project*v_seg_y;
      else
        v_closest_x:=v_old_bx; v_closest_y:=v_old_by;
      end if;
      v_hit:=sqrt(power(v_closest_x-v_target_x,2)+power(v_closest_y-v_target_y,2))<22;
    end if;

    if v_hit then
      if v_owner='host' then
        v_guest:=jsonb_set(v_guest,'{hp}',to_jsonb(greatest(0,(v_guest->>'hp')::integer-20)),true);
        v_host:=jsonb_set(v_host,'{score}',to_jsonb((v_host->>'score')::integer+1),true);
      else
        v_host:=jsonb_set(v_host,'{hp}',to_jsonb(greatest(0,(v_host->>'hp')::integer-20)),true);
        v_guest:=jsonb_set(v_guest,'{score}',to_jsonb((v_guest->>'score')::integer+1),true);
      end if;
    elsif v_life>0 and v_x>0 and v_x<720 and v_y>0 and v_y<420 then
      v_new_bullets:=v_new_bullets||jsonb_build_array(jsonb_build_object(
        'x',v_x,'y',v_y,'vx',v_vx,'vy',v_vy,'owner',v_owner,'life',v_life
      ));
    end if;
  end loop;
  v_bullets:=v_new_bullets;

  -- Fire uses the server-clamped turret angle and server-owned cooldown.
  if coalesce(p_fire,false) and (v_last_shot is null or v_now-v_last_shot>=interval '650 milliseconds') then
    if v_side='host' then v_x:=(v_host->>'x')::double precision; v_y:=(v_host->>'y')::double precision;
    else v_x:=(v_guest->>'x')::double precision; v_y:=(v_guest->>'y')::double precision; end if;
    v_bullets:=v_bullets||jsonb_build_array(jsonb_build_object(
      'x',v_x+cos(v_angle)*28,'y',v_y+sin(v_angle)*28,
      'vx',cos(v_angle)*195,'vy',sin(v_angle)*195,'owner',v_side,'life',3.0
    ));
    v_last_shot:=v_now;
  end if;

  v_host_hp:=(v_host->>'hp')::integer;
  v_guest_hp:=(v_guest->>'hp')::integer;
  if v_host_hp<=0 and v_guest_hp>0 then v_winner:=v_room.guest_id;
  elsif v_guest_hp<=0 and v_host_hp>0 then v_winner:=v_room.host_id;
  elsif v_host_hp<=0 and v_guest_hp<=0 then v_winner:=null; end if;

  if v_host_hp<=0 or v_guest_hp<=0 then
    v_status:='finished';
    update public.duel_rooms set status='finished',winner_id=v_winner where id=p_room_id;
    perform public.bc_award_duel_rewards(p_room_id,v_room.host_id,v_room.guest_id,v_winner);
  end if;

  v_auth.state:=jsonb_build_object('host',v_host,'guest',v_guest,'bullets',v_bullets);
  v_auth.host_seq:=case when v_side='host' then p_seq else v_auth.host_seq end;
  v_auth.guest_seq:=case when v_side='guest' then p_seq else v_auth.guest_seq end;
  v_auth.host_input_at:=case when v_side='host' then v_now else v_auth.host_input_at end;
  v_auth.guest_input_at:=case when v_side='guest' then v_now else v_auth.guest_input_at end;
  v_auth.host_last_shot:=case when v_side='host' then v_last_shot else v_auth.host_last_shot end;
  v_auth.guest_last_shot:=case when v_side='guest' then v_last_shot else v_auth.guest_last_shot end;
  v_auth.last_tick_at:=v_now;
  v_auth.status:=v_status;
  v_auth.winner_id:=v_winner;
  v_auth.updated_at:=v_now;

  update public.duel_authority set
    state=v_auth.state,host_seq=v_auth.host_seq,guest_seq=v_auth.guest_seq,
    host_input_at=v_auth.host_input_at,guest_input_at=v_auth.guest_input_at,
    host_last_shot=v_auth.host_last_shot,guest_last_shot=v_auth.guest_last_shot,
    last_tick_at=v_auth.last_tick_at,status=v_auth.status,winner_id=v_auth.winner_id,updated_at=v_auth.updated_at
  where room_id=p_room_id;

  return jsonb_build_object('state',v_auth.state,'status',v_status,'winner_id',v_winner,
    'next_seq',case when v_side='host' then v_auth.host_seq+1 else v_auth.guest_seq+1 end,
    'updated_at',v_now);
end;
$$;

revoke all on function public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean) from public, anon, authenticated;
grant execute on function public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean) to authenticated;

-- Waiting rooms cancel cleanly; leaving an active duel counts as a forfeit.
alter table public.duel_authority drop constraint if exists duel_authority_status_check;
alter table public.duel_authority add constraint duel_authority_status_check
  check (status in ('playing','finished','cancelled'));

create or replace function public.bc_leave_duel(p_room_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_now timestamptz := clock_timestamp();
  v_winner uuid;
  v_locked_profiles integer;
  v_initial_state jsonb := jsonb_build_object(
    'host',jsonb_build_object('x',115,'y',210,'a',0,'hp',100,'score',0),
    'guest',jsonb_build_object('x',605,'y',210,'a',pi(),'hp',100,'score',0),
    'bullets','[]'::jsonb
  );
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.duel_rooms where id=p_room_id for update;
  if not found then raise exception 'Duel room not found'; end if;
  if v_user<>v_room.host_id and v_user is distinct from v_room.guest_id then
    raise exception 'Not a participant in this duel';
  end if;
  if v_room.status in ('finished','cancelled') then return false; end if;

  -- Keep the same room -> profiles lock order as bc_duel_submit_input.
  -- This serializes leaving with sanctions and reward issuance.
  perform p.id
  from public.profiles p
  where p.id in (v_room.host_id,v_room.guest_id)
  order by p.id
  for update;
  get diagnostics v_locked_profiles = row_count;
  if v_locked_profiles <> case when v_room.guest_id is null then 1 else 2 end then
    raise exception 'Duel participant profile missing';
  end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;

  -- Leaving a waiting room simply cancels it. Leaving an active duel is a
  -- forfeit: the opponent receives the server-confirmed win and rewards.
  if v_room.status='waiting' or v_room.guest_id is null then
    update public.duel_rooms set status='cancelled',winner_id=null where id=p_room_id;
    insert into public.duel_authority(room_id,state,status,winner_id,updated_at)
    values(p_room_id,v_initial_state,'cancelled',null,v_now)
    on conflict(room_id) do update set status='cancelled',winner_id=null,updated_at=v_now;
    return true;
  end if;

  v_winner:=case when v_user=v_room.host_id then v_room.guest_id else v_room.host_id end;
  update public.duel_rooms set status='finished',winner_id=v_winner where id=p_room_id;

  insert into public.duel_authority(room_id,state,status,winner_id,updated_at)
  values(p_room_id,v_initial_state,'finished',v_winner,v_now)
  on conflict(room_id) do update set status='finished',winner_id=v_winner,updated_at=v_now;

  perform public.bc_award_duel_rewards(p_room_id,v_room.host_id,v_room.guest_id,v_winner);

  return true;
end;
$$;

revoke all on function public.bc_leave_duel(uuid) from public, anon, authenticated;
grant execute on function public.bc_leave_duel(uuid) to authenticated;


-- Centralized limits for room creation, matchmaking and room-code guessing.
create table if not exists public.duel_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('create','join','match')),
  window_started_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 1 check (attempts >= 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(user_id,action)
);
alter table public.duel_rate_limits enable row level security;
revoke all on public.duel_rate_limits from public, anon, authenticated;

create or replace function public.bc_duel_check_rate_limit(
  p_action text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_attempts integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_action not in ('create','join','match') or p_limit<1 or p_window_seconds<1 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.duel_rate_limits(user_id,action,window_started_at,attempts,updated_at)
  values(v_user,p_action,v_now,1,v_now)
  on conflict(user_id,action) do update set
    window_started_at=case
      when v_now-public.duel_rate_limits.window_started_at>=make_interval(secs=>p_window_seconds)
      then v_now else public.duel_rate_limits.window_started_at end,
    attempts=case
      when v_now-public.duel_rate_limits.window_started_at>=make_interval(secs=>p_window_seconds)
      then 1 else least(p_limit+1,public.duel_rate_limits.attempts+1) end,
    updated_at=v_now
  returning attempts into v_attempts;

  return v_attempts<=p_limit;
end;
$$;
revoke all on function public.bc_duel_check_rate_limit(text,integer,integer) from public, anon, authenticated;

-- Manual room creation is server-owned; clients no longer INSERT duel_rooms.
create or replace function public.bc_create_duel_room()
returns public.duel_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_code text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if not public.bc_duel_check_rate_limit('create',5,600) then
    raise exception 'Слишком часто создаёшь комнаты. Подожди 10 минут.';
  end if;
  update public.duel_rooms set status='cancelled'
  where host_id=v_user and status='waiting' and guest_id is null
    and ((matchmaking=true and created_at<=clock_timestamp()-interval '3 minutes')
      or (matchmaking=false and created_at<=clock_timestamp()-interval '10 minutes'));
  select * into v_room from public.duel_rooms
  where host_id=v_user and status='waiting' and guest_id is null and matchmaking=false
  order by created_at desc limit 1 for update;
  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    return v_room;
  end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;

  if exists(select 1 from public.duel_rooms where status in ('waiting','playing')
            and (host_id=v_user or guest_id=v_user)) then
    raise exception 'Сначала выйди из текущей комнаты.';
  end if;

  perform pg_advisory_xact_lock(hashtext('bloodchaos_room_code_generation'));
  loop
    v_code:=upper(substr(md5(random()::text||clock_timestamp()::text||gen_random_uuid()::text),1,6));
    exit when not exists(select 1 from public.duel_rooms where code=v_code);
  end loop;

  insert into public.duel_rooms(code,host_id,status,matchmaking)
  values(v_code,v_user,'waiting',false)
  returning * into v_room;
  return v_room;
end;
$$;
revoke all on function public.bc_create_duel_room() from public, anon, authenticated;
grant execute on function public.bc_create_duel_room() to authenticated;
drop policy if exists "players can create own duel room" on public.duel_rooms;
revoke insert on public.duel_rooms from public, anon, authenticated;

-- Room-code joins are rate-limited and expired matchmaking rooms are closed.
create or replace function public.bc_join_duel(p_code text)
returns public.duel_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if not public.bc_duel_check_rate_limit('join',8,60) then
    raise exception 'Слишком много попыток входа. Подожди минуту.';
  end if;
  select * into v_room from public.duel_rooms
  where code=upper(trim(p_code))
  for update;
  if not found then raise exception 'Комната не найдена.'; end if;
  -- Match the active-input lock order: room row first, then participant profile.
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if v_room.status='playing' and (v_room.host_id=v_user or v_room.guest_id=v_user) then
    return v_room;
  end if;
  if exists(select 1 from public.duel_rooms where status in ('waiting','playing')
            and (host_id=v_user or guest_id=v_user)) then
    raise exception 'Ты уже находишься в другой комнате.';
  end if;
  if v_room.host_id=v_user then raise exception 'Нельзя войти в собственную комнату.'; end if;
  if v_room.status<>'waiting' or v_room.guest_id is not null then
    raise exception 'Комната уже занята или бой завершён.';
  end if;
  if (v_room.matchmaking and v_room.created_at<clock_timestamp()-interval '3 minutes')
     or (not v_room.matchmaking and v_room.created_at<clock_timestamp()-interval '10 minutes') then
    update public.duel_rooms set status='cancelled' where id=v_room.id returning * into v_room;
    return v_room;
  end if;

  update public.duel_rooms set guest_id=v_user,status='playing'
  where id=v_room.id returning * into v_room;
  return v_room;
end;
$$;
revoke all on function public.bc_join_duel(text) from public, anon, authenticated;
grant execute on function public.bc_join_duel(text) to authenticated;

-- Random matchmaking reuses the caller's own queue room and expires abandoned
-- queue entries. A player cannot hold several active rooms simultaneously.
create or replace function public.bc_find_match()
returns public.duel_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_code text;
begin
  if v_user is null then raise exception 'Сначала войди в аккаунт.'; end if;
  perform pg_advisory_xact_lock(hashtext('bloodchaos_random_matchmaking'));

  if not public.bc_duel_check_rate_limit('match',6,60) then
    raise exception 'Слишком часто запускаешь поиск. Подожди минуту.';
  end if;

  update public.duel_rooms set status='cancelled'
  where matchmaking=true and status='waiting' and guest_id is null
    and created_at<=clock_timestamp()-interval '3 minutes';
  update public.duel_rooms set status='cancelled'
  where host_id=v_user and status='waiting' and guest_id is null
    and matchmaking=false and created_at<=clock_timestamp()-interval '10 minutes';
  select * into v_room from public.duel_rooms
  where matchmaking=true and status='playing'
    and (host_id=v_user or guest_id=v_user)
  order by created_at desc limit 1 for update;
  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    return v_room;
  end if;

  select * into v_room from public.duel_rooms
  where host_id=v_user and matchmaking=true and status='waiting' and guest_id is null
  order by created_at desc limit 1 for update;
  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    return v_room;
  end if;

  if exists(select 1 from public.duel_rooms where status in ('waiting','playing')
            and (host_id=v_user or guest_id=v_user)) then
    raise exception 'Сначала выйди из текущей комнаты.';
  end if;

  select * into v_room from public.duel_rooms
  where matchmaking=true and status='waiting' and guest_id is null
    and host_id<>v_user and created_at>clock_timestamp()-interval '3 minutes'
  order by created_at asc limit 1 for update;

  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    update public.duel_rooms set guest_id=v_user,status='playing'
    where id=v_room.id returning * into v_room;
    return v_room;
  end if;

  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('bloodchaos_room_code_generation'));
  loop
    v_code:=upper(substr(md5(random()::text||clock_timestamp()::text||gen_random_uuid()::text),1,6));
    exit when not exists(select 1 from public.duel_rooms where code=v_code);
  end loop;
  insert into public.duel_rooms(code,host_id,status,matchmaking)
  values(v_code,v_user,'waiting',true)
  returning * into v_room;
  return v_room;
end;
$$;
revoke all on function public.bc_find_match() from public, anon, authenticated;
grant execute on function public.bc_find_match() to authenticated;
