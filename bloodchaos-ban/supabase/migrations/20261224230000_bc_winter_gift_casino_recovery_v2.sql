do $migration$
declare
  v_definition text;
  v_start integer;
  v_return_start integer;
  v_after_return integer;
  v_end_relative integer;
  v_block_end integer;
  v_old text;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;

  -- Find the claim branch in the live function definition without depending on
  -- PostgreSQL's pretty-printer whitespace or indentation.
  v_start := strpos(v_definition, 'if v_action=''claim'' then');
  if v_start = 0 then raise exception 'Could not locate shared gift claim branch'; end if;

  v_return_start := strpos(substring(v_definition from v_start), 'return v_claim;');
  if v_return_start = 0 then raise exception 'Could not locate shared gift claim return'; end if;
  v_return_start := v_start + v_return_start - 1;
  v_after_return := v_return_start + length('return v_claim;');

  v_end_relative := strpos(substring(v_definition from v_after_return), 'end if;');
  if v_end_relative = 0 then raise exception 'Could not locate end of shared gift claim branch'; end if;
  v_block_end := v_after_return + v_end_relative + length('end if;') - 2;

  v_definition :=
    substring(v_definition from 1 for v_start - 1) ||
    $claim$if v_action='claim' then
    if p_event_id is null then raise exception 'Не указан ID общего подарка.'; end if;
    -- The claim can commit even when the phone times out. Replay an existing
    -- claim before checking the live drop window so the casino can be resumed.
    select * into v_claim_row from public.bc_winter_wonder_claims
      where user_id=v_user and request_id=p_event_id;
    if found then
      v_claim := public.bc_winter_wonder_action('claim',p_event_id);
      return v_claim;
    end if;
    select * into v_state from public.bc_winter_gift_network_state
      where singleton=true;
    if v_state.event_id is distinct from p_event_id
       or v_state.ends_at is null or v_state.ends_at<=clock_timestamp() then
      raise exception 'Этот подарок уже улетел. Лови следующий общий дроп.';
    end if;
    v_claim := public.bc_winter_wonder_action('claim',p_event_id);
    return v_claim;
  end if;$claim$ ||
    substring(v_definition from v_block_end + 1);

  v_old := $old$ends_at=clock_timestamp()+interval '30 seconds'$old$;
  if strpos(v_definition, v_old) = 0 then
    raise exception 'Could not locate shared gift expiry window';
  end if;
  v_definition := replace(v_definition, v_old, $new$ends_at=clock_timestamp()+interval '60 seconds'$new$);

  execute v_definition;
end
$migration$;
