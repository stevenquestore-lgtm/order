do $migration$
declare
  v_definition text;
  v_old_decl text := $old$v_state public.bc_winter_gift_network_state%rowtype;v_roll integer;v_visitor text;$old$;
  v_new_decl text := $new$v_state public.bc_winter_gift_network_state%rowtype;v_roll integer;v_schedule integer;v_visitor text;$new$;
  v_old_block text := $old$  if v_state.next_drop_at<=clock_timestamp() and (v_state.ends_at is null or v_state.ends_at<=clock_timestamp()) then
   v_roll:=floor(random()*100)::integer;
   v_visitor:=case when v_roll<44 then 'santa' when v_roll<88 then 'maiden' else 'courier' end;
   update public.bc_winter_gift_network_state set event_id=extensions.gen_random_uuid(),visitor=v_visitor,
    starts_at=clock_timestamp(),ends_at=clock_timestamp()+interval '30 seconds',
    next_drop_at=clock_timestamp()+interval '2 minutes',
    updated_at=clock_timestamp() where singleton=true returning * into v_state;
  end if;$old$;
  v_new_block text := $new$  if v_state.next_drop_at<=clock_timestamp() and (v_state.ends_at is null or v_state.ends_at<=clock_timestamp()) then
   v_schedule:=floor(random()*100)::integer;
   if v_schedule<10 then
    update public.bc_winter_gift_network_state set event_id=null,visitor=null,starts_at=null,ends_at=null,
     next_drop_at=clock_timestamp()+interval '1 minute',
     updated_at=clock_timestamp() where singleton=true returning * into v_state;
   else
    v_roll:=floor(random()*100)::integer;
    v_visitor:=case when v_roll<44 then 'santa' when v_roll<88 then 'maiden' else 'courier' end;
    update public.bc_winter_gift_network_state set event_id=extensions.gen_random_uuid(),visitor=v_visitor,
     starts_at=clock_timestamp(),ends_at=clock_timestamp()+interval '30 seconds',
     next_drop_at=clock_timestamp()+case
      when v_schedule<20 then interval '1 minute'
      when v_schedule<50 then interval '2 minutes'
      else interval '3 minutes' end,
     updated_at=clock_timestamp() where singleton=true returning * into v_state;
   end if;
  end if;$new$;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;
  if position(v_old_decl in v_definition)=0 or position(v_old_block in v_definition)=0 then
    raise exception 'Expected shared winter gift scheduler was not found; no function changes applied.';
  end if;
  v_definition:=replace(v_definition,v_old_decl,v_new_decl);
  v_definition:=replace(v_definition,v_old_block,v_new_block);
  execute v_definition;
end
$migration$;

-- Prevent an immediate first gift after this cadence is installed.
update public.bc_winter_gift_network_state
set next_drop_at=greatest(next_drop_at,clock_timestamp()+interval '1 minute'),
    updated_at=clock_timestamp()
where singleton=true;
