do $block$
declare v_def text;
begin
 select pg_get_functiondef('public.bc_underground_story_action(text,text)'::regprocedure) into v_def;
 v_def:=replace(v_def,
  $a$  if v_stage=1 and v_choice not in ('trust_ai','distrust_ai') then$a$,
  $b$  if v_choice is null then raise exception 'Выбери один из доступных ответов.'; end if;
  if v_stage=1 and v_choice not in ('trust_ai','distrust_ai') then$b$);
 v_def:=replace(v_def,
  $a$when v_decisions->>'core'='free_core' and v_decisions->>'archive'='save_archive' and v_choice='publish_truth'$a$,
  $b$when v_decisions->>'first_contact'='trust_ai' and v_decisions->>'core'='free_core' and v_decisions->>'archive'='save_archive' and v_choice='publish_truth'$b$);
 v_def:=replace(v_def,
  $a$when v_decisions->>'core'='contain_core' and v_decisions->>'archive'='erase_archive' and v_choice='seal_truth'$a$,
  $b$when v_decisions->>'first_contact'='distrust_ai' and v_decisions->>'core'='contain_core' and v_decisions->>'archive'='erase_archive' and v_choice='seal_truth'$b$);
 if position($a$if v_choice is null then$a$ in v_def)=0
  or position($a$v_decisions->>'first_contact'='trust_ai'$a$ in v_def)=0
  or position($a$v_decisions->>'first_contact'='distrust_ai'$a$ in v_def)=0 then
  raise exception 'Story function hardening patch did not match expected source.';
 end if;
 execute v_def;
end;
$block$;