do $migration$
declare
  v_definition text;
  v_old text := $old$next_drop_at=clock_timestamp()+interval '2 minutes'$old$;
  v_new text := $new$next_drop_at=clock_timestamp()+interval '5 minutes'$new$;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;

  if position(v_new in v_definition)>0 then
    null;
  elsif position(v_old in v_definition)=0 then
    raise exception 'Expected two-minute shared gift schedule was not found; no function changes applied.';
  else
    execute replace(v_definition,v_old,v_new);
  end if;
end
$migration$;

update public.bc_winter_gift_network_state
set next_drop_at=greatest(next_drop_at,clock_timestamp()+interval '5 minutes'),
    updated_at=clock_timestamp()
where singleton=true;
