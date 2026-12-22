-- Steel Arena: seven-wave survival, per-enemy BCoin and a verified completion bonus.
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

  v_old := 'v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),500);\n  v_required_kills:=4+p_wave*2;';
  v_new := 'v_required_kills:=4+p_wave*2;\n  v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),v_required_kills);';
  if position(v_old in v_def)=0 then raise exception 'Expected kill validation was not found'; end if;
  v_def := replace(v_def,v_old,v_new);

  v_old := 'v_reward:=case when p_wave%5=0 then 60 else 10 end;
  v_reward:=least(v_reward,greatest(0,250-v_daily.rewarded));';
  v_new := 'v_reward:=v_valid_kills*3+case when p_wave=7 then 300 else 0 end;
  v_reward:=least(v_reward,greatest(0,3000-v_daily.rewarded));';
  if position(v_old in v_def)=0 then raise exception 'Expected wave reward formula was not found'; end if;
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
