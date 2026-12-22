-- Steel Arena: seven-wave survival, per-enemy BCoin and a verified completion bonus.
alter table public.bc_steel_wave_daily drop constraint if exists bc_steel_wave_daily_rewarded_check;
alter table public.bc_steel_wave_daily add constraint bc_steel_wave_daily_rewarded_check check (rewarded>=0 and rewarded<=3000);
alter table public.bc_steel_wave_rewards drop constraint if exists bc_steel_wave_rewards_reward_check;
alter table public.bc_steel_wave_rewards add constraint bc_steel_wave_rewards_reward_check check (reward>=0 and reward<=3000);
do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef('public.bc_steel_wave_reward_action(uuid,integer,integer,uuid)'::regprocedure)
    into v_def;

  v_old := 'p_wave>1000';
  if position(v_old in v_def)=0 then raise exception 'Expected wave limit was not found'; end if;
  v_def := replace(v_def,v_old,'p_wave>7');

  v_old := 'v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),500);
  v_required_kills:=4+p_wave*2;';
  v_new := 'v_required_kills:=4+p_wave*2;
  v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),v_required_kills);';
  if position(v_old in v_def)=0 then raise exception 'Expected kill validation was not found'; end if;
  v_def := replace(v_def,v_old,v_new);

  v_old := 'v_reward:=case when p_wave%5=0 then 60 else 10 end;
  v_reward:=least(v_reward,greatest(0,250-v_daily.rewarded));';
  v_new := 'v_reward:=v_valid_kills*3+case when p_wave=7 then 300 else 0 end;
  v_reward:=least(v_reward,greatest(0,3000-v_daily.rewarded));';
  if position(v_old in v_def)=0 then raise exception 'Expected wave reward formula was not found'; end if;
  v_def := replace(v_def,v_old,v_new);

  v_old := 'v_wave_duration:=case when v_i=1 then 15 when v_i=2 then 20 when v_i=3 then 30 else 30+(v_i-3)*7 end;
    v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+5;
    if v_elapsed<v_elapsed_to_wave then exit; end if;
    v_max_wave:=v_i;';
  v_new := 'v_wave_duration:=case when v_i=1 then 18 when v_i=2 then 25 when v_i=3 then 32 else 32+(v_i-3)*5 end;
    v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+case when v_i<7 then 5 else 0 end;
    if v_elapsed<v_elapsed_to_wave then exit; end if;
    v_max_wave:=v_i;
    if v_i>=7 then exit; end if;';
  if position(v_old in v_def)=0 then raise exception 'Expected server wave clock was not found'; end if;
  v_def := replace(v_def,v_old,v_new);
  execute v_def;

  select pg_get_functiondef('public.bc_steel_action(text,jsonb,uuid)'::regprocedure)
    into v_def;
  v_old := '-- Objective completion is currently evaluated only by the game client.
    -- Do not persist a client-claimed win as authoritative server statistics.
    -- Rewards remain time-based; wins stay false until objective progress is
    -- independently reported and validated by the server.
    v_valid_won:=false;';
  v_new := 'select count(*)>=7 into v_valid_won
    from public.bc_steel_wave_rewards
    where user_id=v_user and run_id=v_run_id and wave between 1 and 7;';
  if position(v_old in v_def)=0 then raise exception 'Expected win validation block was not found'; end if;
  v_def := replace(v_def,v_old,v_new);
  execute v_def;
end
$migration$;
