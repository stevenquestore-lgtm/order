do $$
declare v_definition text;
begin
 select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
 into v_definition;
 v_definition:=replace(v_definition, 'interval ''18 seconds''', 'interval ''30 seconds''');
 if v_definition not like '%interval ''30 seconds''%' then
   raise exception 'Could not update shared gift event duration';
 end if;
 execute v_definition;
end $$;