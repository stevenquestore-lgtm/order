do $migration$
declare
  v_definition text;
  v_old text := $old$if v_roll<50 then
      v_result:='continue'; v_new_bank:=v_run.bank;
    elsif v_roll<80 then
      v_result:='burn'; v_new_bank:=0;
    else
      v_result:='x5'; v_new_bank:=v_run.bank*5;
    end if;$old$;
  v_new text := $new$if v_roll<50 then
      v_result:='x2'; v_new_bank:=v_run.bank*2;
    elsif v_roll<80 then
      v_result:='burn'; v_new_bank:=0;
    else
      v_result:='x5'; v_new_bank:=v_run.bank*5;
    end if;$new$;
begin
  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_definition;
  if position(v_old in v_definition)=0 then
    raise exception 'Expected winter casino odds block was not found; no function changes applied.';
  end if;
  execute replace(v_definition,v_old,v_new);
end
$migration$;
