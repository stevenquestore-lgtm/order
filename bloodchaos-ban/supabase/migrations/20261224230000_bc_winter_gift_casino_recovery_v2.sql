do $migration$
declare
  v_definition text;
  v_old text;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;

  v_old := $old$  if v_action='claim' then
  if p_event_id is null then raise exception 'Не указан ID общего подарка.'; end if;
  select * into v_state from public.bc_winter_gift_network_state where singleton=true;
  if v_state.event_id is distinct from p_event_id or v_state.ends_at is null or v_state.ends_at<=clock_timestamp() then
   raise exception 'Этот подарок уже улетел. Лови следующий общий дроп.';
  end if;
  v_claim:=public.bc_winter_wonder_action('claim',p_event_id);return v_claim;
 end if;$old$;

  if strpos(v_definition, v_old) = 0 then
    raise exception 'Could not locate shared gift claim block for idempotent recovery';
  end if;

  v_definition := replace(v_definition, v_old, $new$  if v_action='claim' then
  if p_event_id is null then raise exception 'Не указан ID общего подарка.'; end if;
  -- A claim may have committed even if the client timed out. Replay it before checking
  -- the short live-drop window so a retry can recover the same reward and open its casino.
  select * into v_claim_row from public.bc_winter_wonder_claims
   where user_id=v_user and request_id=p_event_id;
  if found then
   v_claim:=public.bc_winter_wonder_action('claim',p_event_id);return v_claim;
  end if;
  select * into v_state from public.bc_winter_gift_network_state where singleton=true;
  if v_state.event_id is distinct from p_event_id or v_state.ends_at is null or v_state.ends_at<=clock_timestamp() then
   raise exception 'Этот подарок уже улетел. Лови следующий общий дроп.';
  end if;
  v_claim:=public.bc_winter_wonder_action('claim',p_event_id);return v_claim;
 end if;$new$);

  -- Give players enough time to catch the falling gift on slower devices or networks.
  v_old := $old$ends_at=clock_timestamp()+interval '18 seconds',$old$;
  if strpos(v_definition, v_old) = 0 then
    raise exception 'Could not locate shared gift expiry window';
  end if;
  v_definition := replace(v_definition, v_old, $new$ends_at=clock_timestamp()+interval '60 seconds',$new$);

  execute v_definition;
end
$migration$;
