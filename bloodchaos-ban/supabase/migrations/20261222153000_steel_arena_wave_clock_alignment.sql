-- Align server wave qualification with the seven-wave client timeline.
-- This migration is idempotent because the preceding migration also applies the
-- corrected clock when replayed into a fresh database.
do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef('public.bc_steel_wave_reward_action(uuid,integer,integer,uuid)'::regprocedure)
    into v_def;

  v_old := 'v_wave_duration:=case when v_i=1 then 15 when v_i=2 then 20 when v_i=3 then 30 else 30+(v_i-3)*7 end;
    v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+5;
    if v_elapsed<v_elapsed_to_wave then exit; end if;
    v_max_wave:=v_i;';
  v_new := 'v_wave_duration:=case when v_i=1 then 18 when v_i=2 then 25 when v_i=3 then 32 else 32+(v_i-3)*5 end;
    v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+case when v_i<7 then 5 else 0 end;
    if v_elapsed<v_elapsed_to_wave then exit; end if;
    v_max_wave:=v_i;
    if v_i>=7 then exit; end if;';

  if position(v_old in v_def)>0 then
    v_def:=replace(v_def,v_old,v_new);
  elsif position(v_new in v_def)=0 then
    raise exception 'Unexpected Steel Arena wave clock; refusing unsafe replacement';
  end if;
  execute v_def;
end
$migration$;
