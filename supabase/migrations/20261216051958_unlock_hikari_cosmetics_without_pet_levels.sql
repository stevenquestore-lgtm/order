-- Unlock every Hikari outfit and accessory immediately.
-- Keep level/XP progression internal; cosmetics are no longer level-gated.
DO $$
DECLARE
  v_def text;
BEGIN
  v_def := pg_get_functiondef('public.bc_pet_action(text,jsonb,uuid)'::regprocedure);
  IF position('Этот камуфляж ещё закрыт.' in v_def) = 0
     OR position('Этот аксессуар ещё закрыт.' in v_def) = 0 THEN
    RAISE EXCEPTION 'Expected Hikari cosmetic level checks were not found; migration stopped.';
  END IF;
  v_def := replace(v_def,
    'if v_level < (case v_choice when ''standard'' then 1 when ''carbon'' then 5 when ''frost'' then 12 when ''inferno'' then 20 else 30 end) then raise exception ''Этот камуфляж ещё закрыт.''; end if;',
    '');
  v_def := replace(v_def,
    'if v_level < (case v_choice when ''none'' then 1 when ''crown'' then 6 when ''glasses'' then 11 when ''armor'' then 21 else 1 end) then raise exception ''Этот аксессуар ещё закрыт.''; end if;',
    '');
  IF position('Этот камуфляж ещё закрыт.' in v_def) > 0
     OR position('Этот аксессуар ещё закрыт.' in v_def) > 0 THEN
    RAISE EXCEPTION 'Could not remove all Hikari cosmetic level checks.';
  END IF;
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.bc_pet_import_legacy(jsonb)'::regprocedure);
  v_def := replace(v_def, 'when ''carbon'' then case when v_level>=5 then ''carbon'' else ''standard'' end', 'when ''carbon'' then ''carbon''');
  v_def := replace(v_def, 'when ''frost'' then case when v_level>=12 then ''frost'' else ''standard'' end', 'when ''frost'' then ''frost''');
  v_def := replace(v_def, 'when ''inferno'' then case when v_level>=20 then ''inferno'' else ''standard'' end', 'when ''inferno'' then ''inferno''');
  v_def := replace(v_def, 'when ''royal'' then case when v_level>=30 then ''royal'' else ''standard'' end', 'when ''royal'' then ''royal''');
  v_def := replace(v_def, 'when ''crown'' then case when v_level>=6 then ''crown'' else ''none'' end', 'when ''crown'' then ''crown''');
  v_def := replace(v_def, 'when ''glasses'' then case when v_level>=11 then ''glasses'' else ''none'' end', 'when ''glasses'' then ''glasses''');
  v_def := replace(v_def, 'when ''armor'' then case when v_level>=21 then ''armor'' else ''none'' end', 'when ''armor'' then ''armor''');
  EXECUTE v_def;
END
$$;
