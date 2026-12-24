do $migration$
declare
  v_definition text;
  v_old text := $old$next_drop_at=clock_timestamp()+interval '90 seconds'$old$;
  v_new text := $new$next_drop_at=clock_timestamp()+interval '2 minutes'$new$;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;
  if position(v_old in v_definition)=0 then
    raise exception 'Expected 90-second winter gift schedule was not found; no function changes applied.';
  end if;
  execute replace(v_definition,v_old,v_new);
end
$migration$;
