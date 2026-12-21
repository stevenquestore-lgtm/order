-- Integration checks for Steel Arena Reforged vehicle roster migration.
do $$
declare
  v_accounts_check text;
  v_runs_check text;
  v_rpc text;
  v_default text;
begin
  select pg_get_constraintdef(oid) into v_accounts_check
  from pg_constraint
  where conrelid='public.bc_steel_accounts'::regclass
    and conname='bc_steel_accounts_selected_class_check';
  if v_accounts_check is null
     or position('assault' in v_accounts_check)=0
     or position('destroyer' in v_accounts_check)=0
     or position('artillery' in v_accounts_check)=0 then
    raise exception 'Selected vehicle constraint does not allow all six classes.';
  end if;

  select pg_get_constraintdef(oid) into v_runs_check
  from pg_constraint
  where conrelid='public.bc_steel_runs'::regclass
    and conname='bc_steel_runs_tank_class_check';
  if v_runs_check is null
     or position('assault' in v_runs_check)=0
     or position('destroyer' in v_runs_check)=0
     or position('artillery' in v_runs_check)=0 then
    raise exception 'Historical run vehicle constraint does not allow all six classes.';
  end if;

  v_rpc := pg_get_functiondef('public.bc_steel_action(text,jsonb,uuid)'::regprocedure);
  if position('''assault''' in v_rpc)=0
     or position('''destroyer''' in v_rpc)=0
     or position('''artillery''' in v_rpc)=0 then
    raise exception 'Authenticated Steel Arena RPC is missing a new vehicle class.';
  end if;
  if position('''assault'' then 1100' in v_rpc)=0
     or position('''destroyer'' then 1600' in v_rpc)=0
     or position('''artillery'' then 2200' in v_rpc)=0 then
    raise exception 'Server-authoritative BCoin vehicle prices are incorrect.';
  end if;

  select column_default into v_default
  from information_schema.columns
  where table_schema='public' and table_name='bc_steel_accounts'
    and column_name='unlocked_classes';
  if v_default is null
     or position('assault' in v_default)=0
     or position('destroyer' in v_default)=0
     or position('artillery' in v_default)=0 then
    raise exception 'New Steel Arena accounts do not receive the six-class unlock state.';
  end if;
end $$;

select 'Steel Arena six-class roster: PASS' as result;
