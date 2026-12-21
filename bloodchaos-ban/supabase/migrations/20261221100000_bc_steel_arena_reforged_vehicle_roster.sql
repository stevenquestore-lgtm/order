-- Steel Arena Reforged Stage 2: expand the authenticated vehicle roster.
-- Existing BCoin balances, unlocked vehicles, selected vehicle, paint, upgrades and run history are preserved.
begin;

alter table public.bc_steel_accounts
  drop constraint if exists bc_steel_accounts_selected_class_check;
alter table public.bc_steel_accounts
  add constraint bc_steel_accounts_selected_class_check
  check (selected_class = any (array[
    'medium'::text,'scout'::text,'heavy'::text,
    'assault'::text,'destroyer'::text,'artillery'::text
  ]));

alter table public.bc_steel_runs
  drop constraint if exists bc_steel_runs_tank_class_check;
alter table public.bc_steel_runs
  add constraint bc_steel_runs_tank_class_check
  check (tank_class = any (array[
    'medium'::text,'scout'::text,'heavy'::text,
    'assault'::text,'destroyer'::text,'artillery'::text
  ]));

alter table public.bc_steel_accounts
  alter column unlocked_classes set default
  '{"medium":true,"scout":false,"heavy":false,"assault":false,"destroyer":false,"artillery":false}'::jsonb;

update public.bc_steel_accounts
set unlocked_classes =
  unlocked_classes ||
  jsonb_build_object(
    'assault', coalesce((unlocked_classes->>'assault')::boolean, false),
    'destroyer', coalesce((unlocked_classes->>'destroyer')::boolean, false),
    'artillery', coalesce((unlocked_classes->>'artillery')::boolean, false)
  )
where not (unlocked_classes ?& array['assault','destroyer','artillery']);

do $steel_vehicle_rpc$
declare
  v_definition text;
  v_updated text;
begin
  v_definition := pg_get_functiondef('public.bc_steel_action(text,jsonb,uuid)'::regprocedure);

  if position('v_class not in (''medium'',''scout'',''heavy'',''assault'',''destroyer'',''artillery'')' in v_definition)=0 then
    v_updated := replace(
      v_definition,
      'v_class not in (''medium'',''scout'',''heavy'')',
      'v_class not in (''medium'',''scout'',''heavy'',''assault'',''destroyer'',''artillery'')'
    );
    if v_updated = v_definition then
      raise exception 'Steel Arena migration stopped: expected class allowlist was not found in bc_steel_action.';
    end if;
    v_definition := v_updated;
  end if;

  if position('v_cost:=case v_class when ''scout'' then 350 when ''heavy'' then 700 when ''assault'' then 1100 when ''destroyer'' then 1600 when ''artillery'' then 2200 else 0 end;' in v_definition)=0 then
    v_updated := replace(
      v_definition,
      'v_cost:=case v_class when ''scout'' then 350 when ''heavy'' then 700 else 0 end;',
      'v_cost:=case v_class when ''scout'' then 350 when ''heavy'' then 700 when ''assault'' then 1100 when ''destroyer'' then 1600 when ''artillery'' then 2200 else 0 end;'
    );
    if v_updated = v_definition then
      raise exception 'Steel Arena migration stopped: expected garage price schedule was not found in bc_steel_action.';
    end if;
    v_definition := v_updated;
  end if;

  execute v_definition;
end;
$steel_vehicle_rpc$;

commit;
